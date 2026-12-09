import { NextRequest, NextResponse } from "next/server";
import {
  getRazorpayCredentials,
  verifyHmacSha256,
  fetchRazorpayPayment,
  fulfillPaidOrder,
} from "@/lib/order-fulfillment";

export async function POST(request: NextRequest) {
  try {
    const {
      orderNumber,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
    } = await request.json();

    if (!orderNumber || !razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
      return NextResponse.json(
        { error: "Missing required payment verification parameters" },
        { status: 400 }
      );
    }

    const { keySecret, configured } = getRazorpayCredentials();
    if (!configured || !keySecret) {
      return NextResponse.json(
        { error: "Payment gateway secret is not configured on the server" },
        { status: 500 }
      );
    }

    // 1. Strict HMAC-SHA256 signature verification (timing-safe)
    const isValidSignature = verifyHmacSha256(
      `${razorpayOrderId}|${razorpayPaymentId}`,
      keySecret,
      razorpaySignature
    );

    if (!isValidSignature) {
      return NextResponse.json(
        { error: "Invalid payment verification signature" },
        { status: 400 }
      );
    }

    // 2. Fetch payment directly from Razorpay API to verify paid amount (paise) & captured/authorized status
    let verifiedAmountPaise: number | undefined;
    const rzPayment = await fetchRazorpayPayment(razorpayPaymentId);
    if (rzPayment) {
      if (rzPayment.order_id && rzPayment.order_id !== razorpayOrderId) {
        return NextResponse.json(
          { error: "Razorpay payment does not match order ID" },
          { status: 400 }
        );
      }
      if (rzPayment.status !== "captured" && rzPayment.status !== "authorized") {
        return NextResponse.json(
          { error: `Payment status is '${rzPayment.status}', not captured` },
          { status: 400 }
        );
      }
      verifiedAmountPaise = Number(rzPayment.amount);
    }

    // 3. Atomic idempotent fulfillment (validates paise, deducts stock once, sends Brevo emails once)
    const result = await fulfillPaidOrder({
      orderNumber,
      razorpayOrderId,
      razorpayPaymentId,
      razorpaySignature,
      verifiedAmountPaise,
    });

    if (!result.success) {
      return NextResponse.json(
        { error: result.error || "Order fulfillment failed" },
        { status: 400 }
      );
    }

    return NextResponse.json({
      success: true,
      alreadyPaid: Boolean(result.alreadyPaid),
      message: "Payment successfully verified and order confirmed.",
      orderNumber,
    });
  } catch (error: any) {
    console.error("Verification error:", error);
    return NextResponse.json({ error: error.message || "Verification failed" }, { status: 500 });
  }
}
