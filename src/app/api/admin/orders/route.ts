import { NextRequest, NextResponse } from "next/server";
import { verifyAdminSession } from "@/utils/auth";
import { createAdminClient } from "@/utils/supabase/admin";
import { sendOrderStatusUpdateEmail } from "@/lib/email";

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
  const { id, order_status, payment_status, tracking_number, tracking_carrier, notify_customer = true } = body;

  if (!id) {
    return NextResponse.json({ error: "Order ID is required" }, { status: 400 });
  }

  const supabase = createAdminClient();

  // Read previous state so we know if status changed
  const { data: previous } = await supabase
    .from("orders")
    .select("order_status, payment_status, tracking_number")
    .eq("id", id)
    .maybeSingle();

  const { data, error } = await supabase
    .from("orders")
    .update({
      order_status,
      payment_status,
      tracking_number,
      tracking_carrier,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*, items:order_items(*)")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Send luxury Brevo status update email when fulfillment status transitions meaningfully
  let emailSent = false;
  const statusChanged = previous?.order_status !== order_status;
  const trackingAdded = !previous?.tracking_number && Boolean(tracking_number);

  if (
    notify_customer &&
    (statusChanged || (order_status === "shipped" && trackingAdded)) &&
    ["processing", "shipped", "delivered", "cancelled"].includes(order_status)
  ) {
    emailSent = await sendOrderStatusUpdateEmail(data);
  }

  return NextResponse.json({ success: true, order: data, emailSent });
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

  // Guard against accidentally deleting an active verified paid order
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
