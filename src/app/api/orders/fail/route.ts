import { NextRequest, NextResponse } from "next/server";
import { markOrderFailed } from "@/lib/order-fulfillment";

export async function POST(request: NextRequest) {
  try {
    const { orderNumber, razorpayOrderId, reason } = await request.json();

    if (!orderNumber && !razorpayOrderId) {
      return NextResponse.json(
        { error: "Order number or Razorpay order ID is required" },
        { status: 400 }
      );
    }

    const result = await markOrderFailed({
      orderNumber,
      razorpayOrderId,
      reason: typeof reason === "string" ? reason.slice(0, 300) : "Payment cancelled or failed",
    });

    return NextResponse.json({
      success: result.success,
      updated: result.updated,
    });
  } catch (error: any) {
    console.error("Mark failed error:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
