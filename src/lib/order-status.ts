import type { OrderStatus, PaymentStatus } from "@/types";

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  placed: "Placed",
  confirmed: "Confirmed",
  processing: "Cutting & Processing",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  pending: "Pending",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
};

export const FULFILLMENT_TIMELINE: Array<{ key: OrderStatus; label: string }> = [
  { key: "placed", label: ORDER_STATUS_LABELS.placed },
  { key: "confirmed", label: ORDER_STATUS_LABELS.confirmed },
  { key: "processing", label: ORDER_STATUS_LABELS.processing },
  { key: "shipped", label: ORDER_STATUS_LABELS.shipped },
  { key: "delivered", label: ORDER_STATUS_LABELS.delivered },
];

export const PAID_ONLY_ORDER_STATUSES: OrderStatus[] = [
  "confirmed",
  "processing",
  "shipped",
  "delivered",
];

export function getOrderStatusLabel(status?: string | null): string {
  if (!status) return "Placed";
  return ORDER_STATUS_LABELS[status as OrderStatus] || status;
}

export function getPaymentStatusLabel(status?: string | null): string {
  if (!status) return "Pending";
  return PAYMENT_STATUS_LABELS[status as PaymentStatus] || status;
}

/**
 * Validates that payment_status and order_status never conflict.
 * Unpaid orders (pending/failed) may ONLY be 'placed' or 'cancelled'.
 */
export function validateOrderStatusPair(
  paymentStatus: string,
  orderStatus: string
): { valid: boolean; error?: string } {
  if (
    (paymentStatus === "pending" || paymentStatus === "failed") &&
    PAID_ONLY_ORDER_STATUSES.includes(orderStatus as OrderStatus)
  ) {
    return {
      valid: false,
      error: `Cannot mark an unpaid (${paymentStatus}) order as "${getOrderStatusLabel(orderStatus)}". Mark Payment Status as Paid first, or keep Fulfillment as Placed / Cancelled.`,
    };
  }
  return { valid: true };
}
