import { NextRequest, NextResponse } from "next/server";
import {
  getRazorpayCredentials,
  verifyHmacSha256,
  fulfillPaidOrder,
  markOrderFailed,
} from "@/lib/order-fulfillment";

export async function POST(request: NextRequest) {
  try {
    const rawBody = await request.text();
    const signature = request.headers.get("x-razorpay-signature") || "";
    const { webhookSecret } = getRazorpayCredentials();

    if (!webhookSecret) {
      console.error("Razorpay webhook received but RAZORPAY_WEBHOOK_SECRET is not set.");
      return NextResponse.json(
        { error: "Webhook secret not configured" },
        { status: 500 }
      );
    }

    if (!verifyHmacSha256(rawBody, webhookSecret, signature)) {
      console.error("Invalid Razorpay webhook HMAC signature");
      return NextResponse.json({ error: "Invalid webhook signature" }, { status: 400 });
    }

    const event = JSON.parse(rawBody);
    const eventType: string = event?.event || "";
    const paymentEntity = event?.payload?.payment?.entity;
    const orderEntity = event?.payload?.order?.entity;

    if (eventType === "payment.captured" || eventType === "order.paid") {
      const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id;
      const razorpayPaymentId = paymentEntity?.id;
      const orderNumber =
        paymentEntity?.notes?.order_number || orderEntity?.receipt || undefined;
      const verifiedAmountPaise =
        typeof paymentEntity?.amount === "number"
          ? paymentEntity.amount
          : typeof orderEntity?.amount_paid === "number"
          ? orderEntity.amount_paid
          : undefined;

      const result = await fulfillPaidOrder({
        orderNumber,
        razorpayOrderId,
        razorpayPaymentId,
        verifiedAmountPaise,
      });

      return NextResponse.json({
        received: true,
        event: eventType,
        fulfilled: result.success,
        alreadyPaid: Boolean(result.alreadyPaid),
      });
    }

    if (eventType === "payment.failed") {
      const razorpayOrderId = paymentEntity?.order_id;
      const orderNumber = paymentEntity?.notes?.order_number;
      const reason =
        paymentEntity?.error_description ||
        paymentEntity?.error_reason ||
        "Payment failed at gateway";

      await markOrderFailed({
        orderNumber,
        razorpayOrderId,
        reason,
      });

      return NextResponse.json({
        received: true,
        event: eventType,
        markedFailed: true,
      });
    }

    return NextResponse.json({ received: true, event: eventType, ignored: true });
  } catch (error: any) {
    console.error("Razorpay webhook processing error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
