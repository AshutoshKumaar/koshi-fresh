import { NextResponse } from "next/server";
import { AdminAccessError, requireAdmin } from "@/lib/admin-access";
import { adminOrderView } from "@/lib/admin-order-data";
import { getAdminDb } from "@/lib/firebase-admin";
import { matchesAdminOrderFilters } from "@/lib/admin-order-filters.mjs";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    await requireAdmin(request);
    const params = new URL(request.url).searchParams;
    const query = (params.get("q") ?? "").trim().toLowerCase();
    const status = params.get("status") ?? "all";
    const method = (params.get("method") ?? "all").trim().toLowerCase();
    if (!["all", "cod", "prepaid"].includes(method)) {
      return NextResponse.json({ success: false, message: "Choose a valid payment method filter." }, { status: 400 });
    }
    const snapshot = await getAdminDb().collection("orders").get();
    const orders = snapshot.docs.map((doc) => adminOrderView(doc.id, doc.data()))
      .filter((order) => matchesAdminOrderFilters(order, { query, status, method }))
      .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
    return NextResponse.json({ success: true, orders });
  } catch (error) {
    const status = error instanceof AdminAccessError ? error.status : 500;
    return NextResponse.json({ success: false, message: error instanceof AdminAccessError ? error.message : "Could not load admin orders." }, { status });
  }
}
