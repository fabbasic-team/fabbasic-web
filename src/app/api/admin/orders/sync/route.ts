import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/utils/auth";
import { createAdminClient } from "@/utils/supabase/admin";
import { syncOrderWithRazorpay } from "@/lib/order-fulfillment";

export async function POST(request: NextRequest) {
  const token = request.cookies.get("fab_admin_session")?.value;
  if (!(await verifyAdminSession(token))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json();
    const { orderId, syncAllPending } = body;
    const supabase = createAdminClient();

    // Per-order "Check Paid"
    if (orderId) {
      const { data: order, error } = await supabase
        .from("orders")
        .select("id, order_number, razorpay_order_id, payment_status")
        .eq("id", orderId)
        .maybeSingle();

      if (error || !order) {
        return NextResponse.json({ error: "Order not found" }, { status: 404 });
      }

      const result = await syncOrderWithRazorpay(order);
      return NextResponse.json({ success: true, orderNumber: order.order_number, ...result });
    }

    // Bulk "Sync Payments" for all pending Razorpay orders
    if (syncAllPending) {
      const { data: pendingOrders, error } = await supabase
        .from("orders")
        .select("id, order_number, razorpay_order_id, payment_status")
        .in("payment_status", ["pending", "failed"])
        .not("razorpay_order_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }

      let recoveredPaid = 0;
      let markedFailed = 0;
      let stillPending = 0;

      for (const order of pendingOrders || []) {
        const res = await syncOrderWithRazorpay(order);
        if (res.status === "paid") recoveredPaid++;
        else if (res.status === "failed") markedFailed++;
        else if (res.status === "pending") stillPending++;
      }

      return NextResponse.json({
        success: true,
        checked: (pendingOrders || []).length,
        recoveredPaid,
        markedFailed,
        stillPending,
      });
    }

    return NextResponse.json(
      { error: "Provide orderId or syncAllPending: true" },
      { status: 400 }
    );
  } catch (error: any) {
    console.error("Admin order sync error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
