import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getStorage } from "firebase-admin/storage";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { getAdminDb } from "@/lib/firebase-admin";
import { requireManagedCatalog } from "@/lib/catalog";

export const runtime = "nodejs";
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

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
    return NextResponse.json({ success: true, url, path });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Could not upload image." }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin(request);
    await requireManagedCatalog();
    const input = await request.json().catch(() => null) as { path?: unknown } | null;
    const path = typeof input?.path === "string" ? input.path : "";
    if (!/^catalog\/[a-f0-9-]+\.(jpg|png|webp)$/.test(path)) return NextResponse.json({ success: false, message: "Invalid catalog image path." }, { status: 400 });
    const [products, settings, coupons] = await Promise.all([
      getAdminDb().collection("catalogProducts").get(), getAdminDb().collection("storeSettings").doc("public").get(),
      getAdminDb().collection("coupons").get(),
    ]);
    const needle = encodeURIComponent(path);
    const referenced = (value: unknown) => {
      const serialized = JSON.stringify(value ?? "");
      return serialized.includes(needle) || serialized.includes(path);
    };
    const referencedByProduct = products.docs.some((doc) => referenced(doc.get("images")));
    const referencedByBanner = referenced(settings.get("homepageBanners"));
    const referencedByOrder = await (async () => {
      const orders = getAdminDb().collection("orders");
      let page = await orders.orderBy("__name__").limit(250).get();
      while (!page.empty) {
        if (page.docs.some((doc) => referenced(doc.get("items")))) return true;
        if (page.size < 250) break;
        page = await orders.orderBy("__name__").startAfter(page.docs[page.docs.length - 1]).limit(250).get();
      }
      return false;
    })();
    const referencedByCoupon = coupons.docs.some((doc) => JSON.stringify(doc.get("image") ?? "").includes(needle));
    if (referencedByProduct || referencedByBanner || referencedByOrder || referencedByCoupon) return NextResponse.json({ success: false, message: "This image is still referenced by a product, banner or historical order." }, { status: 409 });
    const bucketName = process.env.FIREBASE_STORAGE_BUCKET || process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET;
    if (!bucketName) return NextResponse.json({ success: false, message: "Firebase Storage is not configured." }, { status: 503 });
    await getStorage().bucket(bucketName).file(path).delete({ ignoreNotFound: true });
    return NextResponse.json({ success: true, message: "Unused image removed." });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof Error ? error.message : "Could not remove image." }, { status });
  }
}
