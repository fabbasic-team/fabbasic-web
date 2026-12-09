import crypto from "crypto";
import { createAdminClient } from "@/utils/supabase/admin";
import { sendOrderConfirmationEmails } from "@/lib/email";

export function getRazorpayCredentials() {
  const keyId = (process.env.RAZORPAY_KEY_ID || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();
  const keySecret = (process.env.RAZORPAY_KEY_SECRET || "").trim();
  const webhookSecret = (process.env.RAZORPAY_WEBHOOK_SECRET || "").trim();
  const configured =
    Boolean(keyId && keySecret) &&
    !keyId.includes("placeholder") &&
    !keySecret.includes("placeholder");

  return { keyId, keySecret, webhookSecret, configured };
}

export function verifyHmacSha256(payload: string, secret: string, receivedSignature: string): boolean {
  if (!payload || !secret || !receivedSignature) return false;
  const expected = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(receivedSignature.trim(), "utf8");
  if (expectedBuf.length !== receivedBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, receivedBuf);
}

export async function fetchRazorpayPayment(paymentId: string): Promise<any | null> {
  const { keyId, keySecret, configured } = getRazorpayCredentials();
  if (!configured || !paymentId) return null;

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const res = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
    method: "GET",
    headers: { Authorization: `Basic ${auth}` },
    cache: "no-store",
  });
  if (!res.ok) {
    console.error("Razorpay fetch payment failed:", res.status, await res.text());
    return null;
  }
  return res.json();
}

export async function fetchRazorpayOrderPayments(razorpayOrderId: string): Promise<any[]> {
  const { keyId, keySecret, configured } = getRazorpayCredentials();
  if (!configured || !razorpayOrderId) return [];

  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64");
  const res = await fetch(
    `https://api.razorpay.com/v1/orders/${encodeURIComponent(razorpayOrderId)}/payments`,
    {
      method: "GET",
      headers: { Authorization: `Basic ${auth}` },
      cache: "no-store",
    }
  );
  if (!res.ok) {
    console.error("Razorpay fetch order payments failed:", res.status, await res.text());
    return [];
  }
  const data = await res.json();
  return Array.isArray(data?.items) ? data.items : [];
}

export interface FulfillResult {
  success: boolean;
  alreadyPaid?: boolean;
  error?: string;
  order?: any;
}

/**
 * Atomically marks an order as PAID, validates paid amount in paise,
 * decrements stock exactly once, and dispatches confirmation emails once.
 */
export async function fulfillPaidOrder(params: {
  orderNumber?: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  verifiedAmountPaise?: number;
}): Promise<FulfillResult> {
  const supabase = createAdminClient();

  let lookupQuery = supabase.from("orders").select("*, items:order_items(*)");
  if (params.orderNumber) {
    lookupQuery = lookupQuery.eq("order_number", params.orderNumber);
  } else if (params.razorpayOrderId) {
    lookupQuery = lookupQuery.eq("razorpay_order_id", params.razorpayOrderId);
  } else {
    return { success: false, error: "Order identifier required" };
  }

  const { data: existingOrder, error: lookupError } = await lookupQuery.maybeSingle();
  if (lookupError || !existingOrder) {
    return { success: false, error: "Order not found" };
  }

  // Already paid — idempotent exit
  if (existingOrder.payment_status === "paid") {
    return { success: true, alreadyPaid: true, order: existingOrder };
  }

  // Strict paise validation against DB total_amount
  if (typeof params.verifiedAmountPaise === "number") {
    const expectedPaise = Math.round(Number(existingOrder.total_amount) * 100);
    if (Math.abs(params.verifiedAmountPaise - expectedPaise) > 1) {
      console.error(
        `Amount mismatch for ${existingOrder.order_number}: expected ${expectedPaise} paise, got ${params.verifiedAmountPaise} paise`
      );
      return {
        success: false,
        error: `Payment amount mismatch (expected ₹${existingOrder.total_amount})`,
      };
    }
  }

  const nextOrderStatus =
    existingOrder.order_status === "placed" || existingOrder.order_status === "pending"
      ? "confirmed"
      : existingOrder.order_status;

  // Atomic conditional update: only ONE concurrent caller (verify vs webhook vs sync) wins!
  const { data: updatedOrder, error: updateError } = await supabase
    .from("orders")
    .update({
      payment_status: "paid",
      order_status: nextOrderStatus,
      razorpay_payment_id: params.razorpayPaymentId || existingOrder.razorpay_payment_id,
      razorpay_signature: params.razorpaySignature || existingOrder.razorpay_signature,
      updated_at: new Date().toISOString(),
    })
    .eq("id", existingOrder.id)
    .neq("payment_status", "paid")
    .select("*, items:order_items(*)")
    .maybeSingle();

  if (updateError) {
    console.error("Failed to atomically mark order paid:", updateError);
    return { success: false, error: updateError.message };
  }

  // Another concurrent request already fulfilled this order
  if (!updatedOrder) {
    return { success: true, alreadyPaid: true, order: existingOrder };
  }

  // Decrement inventory ONCE
  if (Array.isArray(updatedOrder.items)) {
    for (const item of updatedOrder.items) {
      if (!item.product_id) continue;
      const { data: prod } = await supabase
        .from("products")
        .select("stock_qty")
        .eq("id", item.product_id)
        .maybeSingle();

      if (prod) {
        const newStock = Math.max(0, Number((Number(prod.stock_qty) - Number(item.quantity)).toFixed(2)));
        await supabase
          .from("products")
          .update({
            stock_qty: newStock,
            is_in_stock: newStock > 0,
            updated_at: new Date().toISOString(),
          })
          .eq("id", item.product_id);
      }
    }
  }

  // Send customer + admin Brevo emails ONCE
  await sendOrderConfirmationEmails(updatedOrder);

  return { success: true, alreadyPaid: false, order: updatedOrder };
}

/**
 * Safely persists payment_status = 'failed' without ever downgrading a PAID order.
 */
export async function markOrderFailed(params: {
  orderNumber?: string;
  razorpayOrderId?: string;
  reason?: string;
}): Promise<{ success: boolean; updated: boolean }> {
  const supabase = createAdminClient();

  let query = supabase
    .from("orders")
    .update({
      payment_status: "failed",
      notes: params.reason ? `Payment failed: ${params.reason}` : undefined,
      updated_at: new Date().toISOString(),
    })
    .neq("payment_status", "paid");

  if (params.orderNumber) {
    query = query.eq("order_number", params.orderNumber);
  } else if (params.razorpayOrderId) {
    query = query.eq("razorpay_order_id", params.razorpayOrderId);
  } else {
    return { success: false, updated: false };
  }

  const { data, error } = await query.select("id");
  if (error) {
    console.error("markOrderFailed error:", error);
    return { success: false, updated: false };
  }

  return { success: true, updated: Boolean(data && data.length > 0) };
}

/**
 * Queries Razorpay API directly to reconcile a pending/failed order (UPI dropout protection).
 */
export async function syncOrderWithRazorpay(order: {
  id: string;
  order_number: string;
  razorpay_order_id?: string | null;
  payment_status: string;
}): Promise<{ status: "paid" | "failed" | "pending" | "skipped"; message: string }> {
  const { configured } = getRazorpayCredentials();
  if (!configured || !order.razorpay_order_id) {
    return { status: "skipped", message: "No Razorpay order ID or gateway not configured" };
  }

  if (order.payment_status === "paid") {
    return { status: "paid", message: "Order is already marked paid" };
  }

  const payments = await fetchRazorpayOrderPayments(order.razorpay_order_id);
  if (!payments.length) {
    return { status: "pending", message: "No payment attempts recorded yet on Razorpay" };
  }

  const capturedPayment = payments.find((p) => p.status === "captured");
  if (capturedPayment) {
    const result = await fulfillPaidOrder({
      orderNumber: order.order_number,
      razorpayOrderId: order.razorpay_order_id,
      razorpayPaymentId: capturedPayment.id,
      verifiedAmountPaise: Number(capturedPayment.amount),
    });

    if (result.success) {
      return {
        status: "paid",
        message: result.alreadyPaid
          ? "Already confirmed as paid"
          : `Verified captured payment ${capturedPayment.id} and fulfilled order`,
      };
    }
    return { status: "pending", message: result.error || "Verification mismatch" };
  }

  const pendingOrAuth = payments.find(
    (p) => p.status === "authorized" || p.status === "created"
  );
  if (pendingOrAuth) {
    return {
      status: "pending",
      message: `Payment ${pendingOrAuth.id} is currently '${pendingOrAuth.status}' (not captured yet)`,
    };
  }

  const failedPayment = payments.find((p) => p.status === "failed");
  if (failedPayment) {
    const reason =
      failedPayment.error_description || failedPayment.error_reason || "Payment failed at gateway";
    await markOrderFailed({
      orderNumber: order.order_number,
      razorpayOrderId: order.razorpay_order_id,
      reason,
    });
    return { status: "failed", message: `Razorpay reports failed: ${reason}` };
  }

  return { status: "pending", message: "Payment still pending" };
}
