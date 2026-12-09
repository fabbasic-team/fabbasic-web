import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import { syncOrderWithRazorpay } from "@/lib/order-fulfillment";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const orderNumber = (searchParams.get("order") || "").trim();
    const recheck = searchParams.get("recheck") === "1";

    if (!orderNumber) {
      return NextResponse.json({ error: "Order number is required" }, { status: 400 });
    }

    const supabase = createAdminClient();
    let { data: order, error } = await supabase
      .from("orders")
      .select(
        "id, order_number, customer_name, subtotal, shipping_fee, discount_amount, total_amount, payment_status, order_status, razorpay_order_id, razorpay_payment_id, tracking_carrier, tracking_number, notes, shipping_address, created_at, updated_at, items:order_items(id, product_title, product_slug, product_image, selling_unit, quantity, unit_price, total_price, fabric_details)"
      )
      .eq("order_number", orderNumber)
      .maybeSingle();

    if (error || !order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    // Layer 2 UPI return recovery: if still pending & recheck requested, query Razorpay directly
    if (recheck && order.payment_status === "pending" && order.razorpay_order_id) {
      await syncOrderWithRazorpay(order);
      const refreshed = await supabase
        .from("orders")
        .select(
          "id, order_number, customer_name, subtotal, shipping_fee, discount_amount, total_amount, payment_status, order_status, razorpay_order_id, razorpay_payment_id, tracking_carrier, tracking_number, notes, shipping_address, created_at, updated_at, items:order_items(id, product_title, product_slug, product_image, selling_unit, quantity, unit_price, total_price, fabric_details)"
        )
        .eq("order_number", orderNumber)
        .maybeSingle();
      if (refreshed.data) {
        order = refreshed.data;
      }
    }

    // Return safe tracking view (city/state/postalCode only — no raw phone/street PII dump)
    const safeDestination = order.shipping_address
      ? {
          city: (order.shipping_address as any).city || "",
          state: (order.shipping_address as any).state || "",
          postalCode: (order.shipping_address as any).postalCode || "",
        }
      : null;

    return NextResponse.json({
      order: {
        order_number: order.order_number,
        customer_first_name: (order.customer_name || "").split(" ")[0] || "Valued Client",
        subtotal: Number(order.subtotal),
        shipping_fee: Number(order.shipping_fee),
        discount_amount: Number(order.discount_amount || 0),
        total_amount: Number(order.total_amount),
        payment_status: order.payment_status,
        order_status: order.order_status,
        razorpay_payment_id: order.razorpay_payment_id,
        tracking_carrier: order.tracking_carrier,
        tracking_number: order.tracking_number,
        destination: safeDestination,
        created_at: order.created_at,
        updated_at: order.updated_at,
        items: order.items || [],
      },
    });
  } catch (error: any) {
    console.error("Order track error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
