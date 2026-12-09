import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/utils/auth";
import { createAdminClient } from "@/utils/supabase/admin";
import { sendOrderStatusUpdateEmail } from "@/lib/email";
import { fulfillPaidOrder, restoreOrderStock } from "@/lib/order-fulfillment";
import { validateOrderStatusPair } from "@/lib/order-status";

export async function GET(request: NextRequest) {
  const token = request.cookies.get("fab_admin_session")?.value;
  if (!(await verifyAdminSession(token))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("orders")
    .select("*, items:order_items(*)")
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ orders: data || [] });
}

export async function PUT(request: NextRequest) {
  const token = request.cookies.get("fab_admin_session")?.value;
  if (!(await verifyAdminSession(token))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json();
  const {
    id,
    order_status,
    payment_status,
    tracking_number,
    tracking_carrier,
    notify_customer = true,
  } = body;

  if (!id) {
    return NextResponse.json({ error: "Order ID is required" }, { status: 400 });
  }

  // Enforce zero conflict between payment_status and order_status
  const pairCheck = validateOrderStatusPair(payment_status, order_status);
  if (!pairCheck.valid) {
    return NextResponse.json({ error: pairCheck.error }, { status: 400 });
  }

  const supabase = createAdminClient();

  const { data: previous, error: prevErr } = await supabase
    .from("orders")
    .select("*, items:order_items(*)")
    .eq("id", id)
    .maybeSingle();

  if (prevErr || !previous) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  let emailSent = false;
  let stockRestored = false;

  // Case 1: Admin manually transitions an unpaid order -> PAID
  // Run the exact same atomic fulfillment (CAS stock decrement + Customer & Admin confirmation email)!
  if (previous.payment_status !== "paid" && payment_status === "paid") {
    const fulfillRes = await fulfillPaidOrder({
      orderNumber: previous.order_number,
      razorpayOrderId: previous.razorpay_order_id || undefined,
    });
    if (!fulfillRes.success) {
      return NextResponse.json(
        { error: fulfillRes.error || "Failed to fulfill paid order" },
        { status: 500 }
      );
    }
    emailSent = !fulfillRes.alreadyPaid;
  }

  // Auto-promote 'placed' -> 'confirmed' if paid
  const finalOrderStatus =
    payment_status === "paid" && order_status === "placed" ? "confirmed" : order_status;

  // Case 2: Admin cancels a PAID order that wasn't already cancelled -> restore inventory atomically!
  if (
    previous.payment_status === "paid" &&
    previous.order_status !== "cancelled" &&
    finalOrderStatus === "cancelled"
  ) {
    await restoreOrderStock(previous.items || []);
    stockRestored = true;
  }

  const { data, error } = await supabase
    .from("orders")
    .update({
      order_status: finalOrderStatus,
      payment_status,
      tracking_number: tracking_number?.trim() || null,
      tracking_carrier: tracking_carrier?.trim() || null,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*, items:order_items(*)")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Send luxury Brevo status update email ONLY when status/tracking changes meaningfully on paid or cancelled orders
  const statusChanged = previous.order_status !== finalOrderStatus;
  const trackingAdded = !previous.tracking_number && Boolean(tracking_number?.trim());
  const canSendStatusEmail =
    notify_customer &&
    (statusChanged || (finalOrderStatus === "shipped" && trackingAdded)) &&
    ((payment_status === "paid" &&
      ["processing", "shipped", "delivered"].includes(finalOrderStatus)) ||
      (finalOrderStatus === "cancelled" &&
        (previous.payment_status === "paid" || payment_status === "refunded")));

  if (canSendStatusEmail) {
    emailSent = (await sendOrderStatusUpdateEmail(data)) || emailSent;
  }

  return NextResponse.json({ success: true, order: data, emailSent, stockRestored });
}

export async function DELETE(request: NextRequest) {
  const token = request.cookies.get("fab_admin_session")?.value;
  if (!(await verifyAdminSession(token))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");

  if (!id) {
    return NextResponse.json({ error: "Order ID is required" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: existing } = await supabase
    .from("orders")
    .select("id, payment_status, order_status")
    .eq("id", id)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Order not found" }, { status: 404 });
  }

  if (existing.payment_status === "paid" && existing.order_status !== "cancelled") {
    return NextResponse.json(
      { error: "Cannot delete an active PAID order. Mark it Cancelled first if needed." },
      { status: 400 }
    );
  }

  const { error } = await supabase.from("orders").delete().eq("id", id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}
