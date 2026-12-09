"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  CheckCircle2,
  Clock,
  XCircle,
  Package,
  Truck,
  ArrowRight,
  RefreshCw,
  Loader2,
  Scissors,
  AlertTriangle,
} from "lucide-react";
import {
  FULFILLMENT_TIMELINE,
  getOrderStatusLabel,
  getPaymentStatusLabel,
} from "@/lib/order-status";

interface TrackedItem {
  id: string;
  product_title: string;
  product_slug?: string | null;
  product_image?: string | null;
  selling_unit: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  fabric_details?: {
    brand?: string;
    composition?: string;
    width?: string;
    color?: string;
  } | null;
}

interface TrackedOrder {
  order_number: string;
  customer_first_name: string;
  subtotal: number;
  shipping_fee: number;
  discount_amount: number;
  total_amount: number;
  payment_status: "pending" | "paid" | "failed" | "refunded";
  order_status: "placed" | "confirmed" | "processing" | "shipped" | "delivered" | "cancelled";
  razorpay_payment_id?: string | null;
  tracking_carrier?: string | null;
  tracking_number?: string | null;
  destination?: { city?: string; state?: string; postalCode?: string } | null;
  created_at: string;
  updated_at: string;
  items: TrackedItem[];
}

function stepIndex(status: string): number {
  const idx = FULFILLMENT_TIMELINE.findIndex((s) => s.key === status);
  return idx >= 0 ? idx : 0;
}

export default function OrderStatusClient({
  orderNumber,
  initialRecheck = false,
}: {
  orderNumber: string;
  initialRecheck?: boolean;
}) {
  const [order, setOrder] = useState<TrackedOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchOrder = useCallback(
    async (recheck: boolean = false, silent: boolean = false) => {
      if (!orderNumber) {
        setLoading(false);
        setError("No order number specified.");
        return;
      }

      if (!silent) setRefreshing(true);
      try {
        const res = await fetch(
          `/api/orders/track?order=${encodeURIComponent(orderNumber)}${recheck ? "&recheck=1" : ""}`,
          { cache: "no-store" }
        );
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Order not found");
          setOrder(null);
        } else {
          setOrder(data.order);
          setError(null);
        }
      } catch {
        if (!silent) setError("Could not reach order status service. Please retry.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [orderNumber]
  );

  // Initial load (runs UPI recovery check when initialRecheck=true)
  useEffect(() => {
    fetchOrder(initialRecheck, false);
  }, [fetchOrder, initialRecheck]);

  // 1-to-1 live tab-focus refresh (when customer switches back from UPI app or checks later)
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") {
        fetchOrder(order?.payment_status === "pending", true);
      }
    };
    window.addEventListener("focus", handleVisibilityOrFocus);
    document.addEventListener("visibilitychange", handleVisibilityOrFocus);
    return () => {
      window.removeEventListener("focus", handleVisibilityOrFocus);
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
    };
  }, [fetchOrder, order?.payment_status]);

  // Live auto-sync: every 5s while payment is pending (UPI callback), every 12s while active fulfillment
  useEffect(() => {
    if (!order) return;
    if (order.order_status === "delivered" || order.order_status === "cancelled") return;
    if (order.payment_status === "failed" || order.payment_status === "refunded") return;

    const isPendingNow = order.payment_status === "pending";
    const intervalMs = isPendingNow ? 5000 : 12000;
    let polls = 0;

    const timer = setInterval(() => {
      polls++;
      if (polls > 25) {
        clearInterval(timer);
        return;
      }
      fetchOrder(isPendingNow, true);
    }, intervalMs);

    return () => clearInterval(timer);
  }, [order, fetchOrder]);

  if (loading) {
    return (
      <div className="py-24 text-center space-y-4">
        <Loader2 className="w-8 h-8 animate-spin text-gold mx-auto" />
        <p className="text-sm text-charcoal">Checking live order &amp; payment status...</p>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="max-w-lg mx-auto text-center py-16 space-y-5 bg-white p-8 border border-beige-border rounded-sm">
        <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
        <h1 className="text-2xl font-serif text-navy">Order Not Found</h1>
        <p className="text-sm text-charcoal font-light">
          {error || "We could not find an order matching that number."}
        </p>
        <div className="flex justify-center gap-3 pt-2">
          <Link
            href="/track-order"
            className="px-6 py-2.5 bg-navy text-ivory text-xs uppercase tracking-luxury font-semibold rounded"
          >
            Try Another Number
          </Link>
          <Link
            href="/collections"
            className="px-6 py-2.5 border border-beige-border text-navy text-xs uppercase tracking-luxury font-semibold rounded"
          >
            Explore Fabrics
          </Link>
        </div>
      </div>
    );
  }

  const isPaid = order.payment_status === "paid";
  const isFailed = order.payment_status === "failed";
  const isPending = order.payment_status === "pending";
  const isRefunded = order.payment_status === "refunded";
  const isCancelled = order.order_status === "cancelled";

  const currentStep = stepIndex(order.order_status);

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Honest Top Status Hero */}
      <div className="text-center space-y-4">
        {isCancelled ? (
          <>
            <div className="w-20 h-20 rounded-full bg-red-50 text-red-600 mx-auto flex items-center justify-center border border-red-200">
              <XCircle className="w-10 h-10" />
            </div>
            <p className="text-xs uppercase tracking-luxury text-red-600 font-bold">
              ORDER CANCELLED
            </p>
            <h1 className="text-3xl sm:text-4xl font-serif text-navy font-light">
              This Order Has Been Cancelled
            </h1>
            <p className="text-sm text-charcoal font-light max-w-lg mx-auto">
              {isRefunded
                ? "Your payment has been refunded. Please allow 5–7 business days for your bank to reflect the credit."
                : "If you have questions regarding this order, please reach out to our client concierge."}
            </p>
          </>
        ) : isFailed ? (
          <>
            <div className="w-20 h-20 rounded-full bg-red-50 text-red-600 mx-auto flex items-center justify-center border border-red-200">
              <XCircle className="w-10 h-10" />
            </div>
            <p className="text-xs uppercase tracking-luxury text-red-600 font-bold">
              PAYMENT FAILED • ORDER NOT CONFIRMED
            </p>
            <h1 className="text-3xl sm:text-4xl font-serif text-navy font-light">
              Payment Could Not Be Completed
            </h1>
            <p className="text-sm text-charcoal font-light max-w-lg mx-auto">
              Your payment for order <strong>#{order.order_number}</strong> did not go through, so this order is <strong>not confirmed</strong>. If money was debited by your bank, click Re-check Status below before placing a new order.
            </p>
          </>
        ) : isPending ? (
          <>
            <div className="w-20 h-20 rounded-full bg-amber-50 text-amber-600 mx-auto flex items-center justify-center border border-amber-200">
              <Clock className="w-10 h-10" />
            </div>
            <p className="text-xs uppercase tracking-luxury text-amber-700 font-bold">
              PAYMENT PENDING • VERIFICATION IN PROGRESS
            </p>
            <h1 className="text-3xl sm:text-4xl font-serif text-navy font-light">
              Awaiting Payment Confirmation
            </h1>
            <p className="text-sm text-charcoal font-light max-w-lg mx-auto">
              We have recorded order <strong>#{order.order_number}</strong>, but payment has not been confirmed yet. If you just completed UPI/card payment, wait a few seconds or tap <strong>Re-check Payment</strong> below.
            </p>
          </>
        ) : (
          <>
            <div className="w-20 h-20 rounded-full bg-gold/10 text-gold mx-auto flex items-center justify-center border border-gold/30">
              <CheckCircle2 className="w-10 h-10" />
            </div>
            <p className="text-xs uppercase tracking-luxury text-gold font-semibold">
              PAYMENT VERIFIED • {getOrderStatusLabel(order.order_status).toUpperCase()}
            </p>
            <h1 className="text-3xl sm:text-5xl font-serif text-navy font-light tracking-tight">
              Thank You, {order.customer_first_name}
            </h1>
            <p className="text-sm sm:text-base text-charcoal font-light max-w-lg mx-auto leading-relaxed">
              Your payment has been verified and our clothiers are handling your fabric order.
            </p>
          </>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            onClick={() => fetchOrder(isPending || isFailed, false)}
            disabled={refreshing}
            className="inline-flex items-center gap-2 px-4 py-2 bg-white hover:bg-beige-subtle text-navy border border-beige-border text-xs uppercase tracking-luxury font-semibold rounded transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-gold ${refreshing ? "animate-spin" : ""}`} />
            <span>{isPending || isFailed ? "Re-check Payment Status" : "Refresh Live Status"}</span>
          </button>

          {(isFailed || isPending) && (
            <Link
              href="/checkout"
              className="inline-flex items-center gap-2 px-5 py-2 bg-navy hover:bg-navy-deep text-ivory text-xs uppercase tracking-luxury font-semibold rounded transition-colors"
            >
              <span>Return to Checkout</span>
              <ArrowRight className="w-3.5 h-3.5 text-gold" />
            </Link>
          )}
        </div>
      </div>

      {/* Main Order Card */}
      <div className="bg-white p-6 sm:p-8 border border-beige-border rounded-sm shadow-sm space-y-6">
        {/* Top Metadata Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-beige-border pb-4">
          <div>
            <span className="text-[11px] text-charcoal/70 uppercase tracking-subtle block">
              Order Number
            </span>
            <span className="font-mono font-bold text-navy text-lg sm:text-xl">
              {order.order_number}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Payment Badge */}
            <span
              className={`px-3 py-1 text-[11px] font-bold uppercase tracking-wider rounded border ${
                isPaid
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : isFailed
                  ? "bg-red-50 text-red-700 border-red-200"
                  : isRefunded
                  ? "bg-slate-100 text-slate-700 border-slate-300"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }`}
            >
              Payment: {getPaymentStatusLabel(order.payment_status)}
            </span>

            {/* Fulfillment Badge (only shown as active fulfillment when paid or cancelled) */}
            {(isPaid || isCancelled) && (
              <span
                className={`px-3 py-1 text-[11px] font-bold uppercase tracking-wider rounded border ${
                  isCancelled
                    ? "bg-red-50 text-red-700 border-red-200"
                    : "bg-navy/5 text-navy border-navy/20"
                }`}
              >
                Status: {getOrderStatusLabel(order.order_status)}
              </span>
            )}
          </div>
        </div>

        {/* 1-to-1 Fulfillment Stepper (ONLY shown for verified PAID & non-cancelled orders) */}
        {isPaid && !isCancelled && (
          <div className="py-2">
            <div className="grid grid-cols-5 gap-2">
              {FULFILLMENT_TIMELINE.map((step, idx) => {
                const completed = idx <= currentStep;
                return (
                  <div key={step.key} className="text-center space-y-2">
                    <div
                      className={`h-1.5 rounded-full transition-colors ${
                        completed ? "bg-gold" : "bg-beige-border"
                      }`}
                    />
                    <span
                      className={`text-[10px] sm:text-[11px] uppercase tracking-wider block ${
                        completed ? "text-navy font-bold" : "text-charcoal/50"
                      }`}
                    >
                      {step.label}
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Dispatch Info / Tracking AWB */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs text-charcoal pt-6 mt-4 border-t border-beige-border/60">
              <div className="flex items-start gap-3">
                <Scissors className="w-4 h-4 text-gold flex-shrink-0 mt-0.5" />
                <div>
                  <span className="font-semibold text-navy block">Cutting &amp; Inspection</span>
                  <span>
                    {order.order_status === "shipped" || order.order_status === "delivered"
                      ? "Completed and handed over to courier."
                      : "Measured and inspected before dispatch (24–48 business hours)."}
                  </span>
                </div>
              </div>
              <div className="flex items-start gap-3">
                {order.tracking_number ? (
                  <Truck className="w-4 h-4 text-gold flex-shrink-0 mt-0.5" />
                ) : (
                  <Package className="w-4 h-4 text-gold flex-shrink-0 mt-0.5" />
                )}
                <div>
                  <span className="font-semibold text-navy block">
                    {order.tracking_number
                      ? `Courier: ${order.tracking_carrier || "Insured Partner"}`
                      : "Insured Delivery"}
                  </span>
                  {order.tracking_number ? (
                    <span className="font-mono font-bold text-navy">
                      AWB: {order.tracking_number}
                    </span>
                  ) : (
                    <span>
                      {order.destination?.city
                        ? `Shipping to ${order.destination.city}, ${order.destination.state}`
                        : "Tracking AWB will appear here once dispatched."}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Ordered Fabric Items */}
        {order.items.length > 0 && (
          <div className="space-y-3 pt-2 border-t border-beige-border">
            <h2 className="text-xs uppercase tracking-luxury text-navy font-semibold">
              Ordered Selections ({order.items.length})
            </h2>
            <div className="divide-y divide-beige-border border border-beige-border rounded-sm">
              {order.items.map((item) => {
                const unitLabel =
                  item.selling_unit === "per_metre"
                    ? "metres"
                    : item.selling_unit === "set"
                    ? item.quantity === 1
                      ? "set"
                      : "sets"
                    : item.quantity === 1
                    ? "pc"
                    : "pcs";

                return (
                  <div key={item.id} className="p-3.5 flex items-center gap-4">
                    <div className="relative w-14 h-16 bg-beige-subtle border border-beige-border rounded overflow-hidden flex-shrink-0 flex items-center justify-center">
                      {item.product_image ? (
                        <Image
                          src={item.product_image}
                          alt={item.product_title}
                          fill
                          className="object-cover"
                        />
                      ) : (
                        <span className="text-[10px] font-serif text-navy/40">FB</span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0 text-xs">
                      <p className="font-semibold text-navy line-clamp-1">{item.product_title}</p>
                      {(item.fabric_details?.color || item.fabric_details?.width) && (
                        <p className="text-[11px] text-charcoal/70 mt-0.5">
                          {[item.fabric_details?.color, item.fabric_details?.width]
                            .filter(Boolean)
                            .join(" • ")}
                        </p>
                      )}
                      <p className="text-charcoal/70 mt-0.5">
                        {item.quantity} {unitLabel} × ₹{Number(item.unit_price).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <span className="font-bold text-navy text-sm whitespace-nowrap">
                      ₹{Number(item.total_price).toLocaleString("en-IN")}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Exact Totals Breakdown (Subtotal = items only, Total = Subtotal - Discount + Shipping) */}
        <div className="border-t border-beige-border pt-4 space-y-1.5 text-xs text-charcoal">
          <div className="flex justify-between">
            <span>Items Subtotal</span>
            <span className="font-medium text-navy">
              ₹{order.subtotal.toLocaleString("en-IN")}
            </span>
          </div>
          {order.discount_amount > 0 && (
            <div className="flex justify-between text-emerald-700">
              <span>Discount</span>
              <span>- ₹{order.discount_amount.toLocaleString("en-IN")}</span>
            </div>
          )}
          <div className="flex justify-between">
            <span>Shipping</span>
            <span className="font-medium text-navy">
              {order.shipping_fee === 0
                ? "Complimentary"
                : `₹${order.shipping_fee.toLocaleString("en-IN")}`}
            </span>
          </div>
          <div className="flex justify-between text-base font-bold text-navy pt-2 border-t border-beige-border">
            <span>{isPaid ? "Total Paid" : "Order Total"}</span>
            <span>₹{order.total_amount.toLocaleString("en-IN")}</span>
          </div>
        </div>
      </div>

      {/* Bottom Navigation */}
      <div className="text-center pt-2">
        <Link
          href="/collections"
          className="inline-flex items-center justify-center gap-2 px-8 py-3.5 bg-navy hover:bg-navy-deep text-ivory text-xs uppercase tracking-luxury font-semibold transition-colors rounded shadow"
        >
          <span>Continue Exploring Fabrics</span>
          <ArrowRight className="w-4 h-4 text-gold" />
        </Link>
      </div>
    </div>
  );
}
