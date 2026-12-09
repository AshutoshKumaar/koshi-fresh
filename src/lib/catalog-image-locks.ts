import "server-only";
import type { Transaction, Firestore } from "firebase-admin/firestore";

export function catalogImagePath(value: string) {
  try {
    const url = new URL(value);
    if (url.hostname !== "firebasestorage.googleapis.com") return null;
    const decoded = decodeURIComponent(url.pathname);
    const match = decoded.match(/\/o\/(catalog\/[a-f0-9-]+\.(?:jpg|png|webp))$/i);
    return match?.[1] ?? null;
  } catch { return null; }
}

export async function assertCatalogImagesAvailable(transaction: Transaction, db: Firestore, values: string[]) {
  const paths = [...new Set(values.map(catalogImagePath).filter((path): path is string => Boolean(path)))];
  const snapshots = await Promise.all(paths.map((path) => transaction.get(db.collection("catalogImageLocks").doc(path.replaceAll("/", "__")))));
  snapshots.forEach((snapshot, index) => {
    const state = snapshot.get("state");
    if (state === "deleting" || state === "deleted") throw new Error(`Catalog image ${paths[index]} is being deleted or has been removed.`);
  });
}
