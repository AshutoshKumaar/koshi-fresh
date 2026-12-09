import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getStorage } from "firebase-admin/storage";
import { FieldValue, type DocumentReference } from "firebase-admin/firestore";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { requireManagedCatalog } from "@/lib/catalog";
import { catalogImagePath } from "@/lib/catalog-image-locks";

export const runtime = "nodejs";
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

async function isReferenced(db: ReturnType<typeof getAdminDb>, path: string) {
  const [products, settings, coupons] = await Promise.all([
    db.collection("catalogProducts").get(), db.collection("storeSettings").doc("public").get(), db.collection("coupons").get(),
  ]);
  const needle = encodeURIComponent(path);
  const referenced = (value: unknown) => {
    const serialized = JSON.stringify(value ?? "");
    return serialized.includes(needle) || serialized.includes(path);
  };
  if (products.docs.some((doc) => referenced(doc.get("images"))) || referenced(settings.get("homepageBanners")) || coupons.docs.some((doc) => referenced(doc.get("image")))) return true;
  const orders = db.collection("orders");
  let page = await orders.orderBy("__name__").limit(250).get();
  while (!page.empty) {
    if (page.docs.some((doc) => referenced(doc.get("items")))) return true;
    if (page.size < 250) break;
    page = await orders.orderBy("__name__").startAfter(page.docs[page.docs.length - 1]).limit(250).get();
  }
  return false;
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    await requireManagedCatalog();
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File) || !TYPES[file.type] || file.size <= 0 || file.size > 5 * 1024 * 1024) return NextResponse.json({ success: false, message: "Choose a JPG, PNG or WebP image up to 5 MB." }, { status: 400 });
    const bucketName = process.env.FIREBASE_STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
    if (!bucketName) return NextResponse.json({ success: false, message: "Firebase Storage is not configured." }, { status: 503 });
    const path = `catalog/${randomUUID()}.${TYPES[file.type]}`;
    const bucket = getStorage().bucket(bucketName);
    const destination = bucket.file(path);
    const downloadToken = randomUUID();
    await destination.save(Buffer.from(await file.arrayBuffer()), { resumable: false, metadata: { contentType: file.type, cacheControl: "public, max-age=31536000, immutable", metadata: { uploadedBy: admin.uid, firebaseStorageDownloadTokens: downloadToken } } });
    const url = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket.name)}/o/${encodeURIComponent(path)}?alt=media&token=${downloadToken}`;
    try {
      const auditRef = getAdminDb().collection("adminAuditLogs").doc();
      await auditRef.create({ entity: "catalog_image", action: "upload", actorUid: admin.uid, path, occurredAt: FieldValue.serverTimestamp() });
    } catch (error) {
      await destination.delete({ ignoreNotFound: true }).catch(() => undefined);
      throw error;
    }
    return NextResponse.json({ success: true, url, path });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Could not upload image." }, { status });
  }
}

export async function DELETE(request: Request) {
  let lockedRef: DocumentReference | null = null;
  let storageDeleted = false;
  try {
    const admin = await requireAdmin(request);
    await requireManagedCatalog();
    const input = await request.json().catch(() => null) as { path?: unknown } | null;
    const path = typeof input?.path === "string" ? input.path : "";
    if (!/^catalog\/[a-f0-9-]+\.(jpg|png|webp)$/.test(path)) return NextResponse.json({ success: false, message: "Invalid catalog image path." }, { status: 400 });
    const db = getAdminDb();
    const imagePath = catalogImagePath(`https://firebasestorage.googleapis.com/v0/b/example/o/${encodeURIComponent(path)}?alt=media`);
    if (!imagePath || imagePath !== path) return NextResponse.json({ success: false, message: "Invalid catalog image path." }, { status: 400 });
    const lockRef = db.collection("catalogImageLocks").doc(path.replaceAll("/", "__"));
    if (await isReferenced(db, path)) return NextResponse.json({ success: false, message: "This image is still referenced by a product, banner or historical order." }, { status: 409 });
    await db.runTransaction(async (transaction) => {
      const lock = await transaction.get(lockRef);
      if (["deleting", "deleted"].includes(String(lock.get("state")))) throw new Error("This image is already being removed or has been deleted.");
      transaction.set(lockRef, { path, state: "deleting", deleteRequestedBy: admin.uid, deleteRequestedAt: FieldValue.serverTimestamp() }, { merge: true });
    });
    lockedRef = lockRef;
    // Close the race where a reference commits between the first scan and acquiring the lock.
    if (await isReferenced(db, path)) {
      await lockRef.set({ state: "ready", deleteRequestedBy: null, deleteRequestedAt: null }, { merge: true });
      lockedRef = null;
      return NextResponse.json({ success: false, message: "This image became referenced while deletion was starting." }, { status: 409 });
    }
    const bucketName = process.env.FIREBASE_STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
    if (!bucketName) return NextResponse.json({ success: false, message: "Firebase Storage is not configured." }, { status: 503 });
    await getStorage().bucket(bucketName).file(path).delete({ ignoreNotFound: true });
    storageDeleted = true;
    const auditRef = db.collection("adminAuditLogs").doc();
    await db.runTransaction(async (transaction) => {
      const lock = await transaction.get(lockRef);
      if (lock.get("state") !== "deleting") throw new Error("Image deletion lock changed unexpectedly.");
      transaction.set(lockRef, { path, state: "deleted", deletedBy: admin.uid, deletedAt: FieldValue.serverTimestamp() }, { merge: true });
      transaction.create(auditRef, { entity: "catalog_image", action: "delete", actorUid: admin.uid, path, occurredAt: FieldValue.serverTimestamp() });
    });
    lockedRef = null;
    return NextResponse.json({ success: true, message: "Unused image removed." });
  } catch (error) {
    if (lockedRef && !storageDeleted) await lockedRef.set({ state: "ready", deleteRequestedBy: null, deleteRequestedAt: null }, { merge: true }).catch(() => undefined);
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Could not remove image." }, { status });
  }
}
