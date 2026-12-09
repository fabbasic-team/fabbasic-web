"use client";

import React, { useState, useEffect, useCallback } from "react";
import Image from "next/image";
import {
  ShoppingBag,
  Eye,
  X,
  Loader2,
  RefreshCw,
  Download,
  ShieldCheck,
  Printer,
  Trash2,
  Mail,
} from "lucide-react";
import { Order } from "@/types";
import { getOrderStatusLabel, getPaymentStatusLabel } from "@/lib/order-status";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [statusUpdateLoading, setStatusUpdateLoading] = useState(false);
  const [syncingAll, setSyncingAll] = useState(false);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [checkingOrderId, setCheckingOrderId] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const fetchOrders = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/orders", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setOrders(data.orders || []);
      }
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  // Refresh live orders when returning to the tab
  useEffect(() => {
    const onFocus = () => fetchOrders();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [fetchOrders]);

  const handleSyncAllPending = async () => {
    setSyncingAll(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/admin/orders/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ syncAllPending: true }),
      });
      const data = await res.json();
      if (res.ok) {
        setSyncMessage(
          `Checked ${data.checked} pending/failed Razorpay orders: ${data.recoveredPaid} recovered as PAID, ${data.markedFailed} marked FAILED, ${data.stillPending} still pending.`
        );
        await fetchOrders();
      } else {
        setSyncMessage(data.error || "Sync failed");
      }
    } catch {
      setSyncMessage("Error syncing payments with Razorpay");
    } finally {
      setSyncingAll(false);
    }
  };

  const handleCheckOrderPaid = async (orderId: string) => {
    setCheckingOrderId(orderId);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/admin/orders/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      });
      const data = await res.json();
      if (res.ok) {
        setSyncMessage(`${data.orderNumber}: ${data.message}`);
        await fetchOrders();
      } else {
        setSyncMessage(data.error || "Payment check failed");
      }
    } catch {
      setSyncMessage("Error checking payment status");
    } finally {
      setCheckingOrderId(null);
    }
  };

  const handleUpdateStatus = async (
    orderId: string,
    orderStatus: string,
    paymentStatus: string,
    carrier?: string,
    tracking?: string
  ) => {
    setStatusUpdateLoading(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: orderId,
          order_status: orderStatus,
          payment_status: paymentStatus,
          tracking_carrier: carrier,
          tracking_number: tracking,
        }),
      });

      const resData = await res.json().catch(() => ({}));
      if (res.ok) {
        await fetchOrders();
        setSelectedOrder(null);
        const notes: string[] = ["Order updated."];
        if (resData.stockRestored) notes.push("Stock restored to inventory.");
        if (resData.emailSent) notes.push("Customer notified via Brevo email.");
        setSyncMessage(notes.join(" "));
      } else {
        alert(resData.error || "Failed to update order");
      }
    } catch {
      alert("Error updating order");
    } finally {
      setStatusUpdateLoading(false);
    }
  };

  const handleDeleteOrder = async (order: Order) => {
    if (order.payment_status === "paid" && order.order_status !== "cancelled") {
      alert("Active PAID orders cannot be deleted directly. Mark it Cancelled first.");
      return;
    }
    if (!confirm(`Delete order ${order.order_number}? This cannot be undone.`)) return;

    try {
      const res = await fetch(`/api/admin/orders?id=${order.id}`, { method: "DELETE" });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setOrders((prev) => prev.filter((o) => o.id !== order.id));
        if (selectedOrder?.id === order.id) setSelectedOrder(null);
        setSyncMessage(`Deleted order ${order.order_number}.`);
      } else {
        alert(data.error || "Failed to delete order");
      }
    } catch {
      alert("Error deleting order");
    }
  };

  const handleSendTestEmail = async () => {
    setSendingTestEmail(true);
    setSyncMessage(null);
    try {
      const res = await fetch("/api/admin/test-email", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setSyncMessage(`Test email sent via Brevo to ${data.to} (Message ID: ${data.messageId || "queued"}).`);
      } else {
        setSyncMessage(`Test email failed: ${data.error || "Unknown error"}`);
      }
    } catch {
      setSyncMessage("Error sending test email");
    } finally {
      setSendingTestEmail(false);
    }
  };

  // 1-Click CSV Dispatch Manifest Export (Strictly PAID & non-cancelled, Oldest -> Newest)
  const handleExportDispatchCsv = () => {
    const dispatchable = [...orders]
      .filter((o) => o.payment_status === "paid" && o.order_status !== "cancelled")
      .sort((a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime());

    if (!dispatchable.length) {
      alert("No verified paid orders available to export.");
      return;
    }

    const escapeCsv = (val: unknown) => {
      const s = String(val ?? "").replace(/"/g, '""');
      return `"${s}"`;
    };

    const headers = [
      "Order Number",
      "Order Date (IST)",
      "Customer Name",
      "Phone",
      "Email",
      "Address",
      "City",
      "State",
      "PINCODE",
      "Items & Specs",
      "Subtotal (INR)",
      "Shipping (INR)",
      "Total Paid (INR)",
      "Order Status",
      "Courier",
      "Tracking AWB",
      "Razorpay Payment ID",
    ];

    const rows = dispatchable.map((o) => {
      const addr = o.shipping_address;
      const itemsText = (o.items || [])
        .map((it) => {
          const unit =
            it.selling_unit === "per_metre"
              ? "m"
              : it.selling_unit === "set"
              ? "set"
              : "pc";
          const color = it.fabric_details?.color ? ` (${it.fabric_details.color})` : "";
          return `${it.product_title}${color} x ${it.quantity}${unit}`;
        })
        .join(" | ");

      const istDate = new Date(o.created_at).toLocaleString("en-IN", {
        timeZone: "Asia/Kolkata",
      });

      return [
        o.order_number,
        istDate,
        o.customer_name,
        o.customer_phone,
        o.customer_email,
        [addr?.addressLine1, addr?.addressLine2].filter(Boolean).join(", "),
        addr?.city || "",
        addr?.state || "",
        addr?.postalCode || "",
        itemsText,
        Number(o.subtotal).toFixed(2),
        Number(o.shipping_fee).toFixed(2),
        Number(o.total_amount).toFixed(2),
        o.order_status,
        o.tracking_carrier || "",
        o.tracking_number || "",
        o.razorpay_payment_id || "",
      ]
        .map(escapeCsv)
        .join(",");
    });

    const csv = [headers.map(escapeCsv).join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fab-basic-dispatch-manifest-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  // Print clean packing slip (no dark photos, bordered PINCODE box, clean item specs)
  const handlePrintPackingSlip = (order: Order) => {
    if (order.payment_status !== "paid" || order.order_status === "cancelled") {
      alert("Unpaid or cancelled orders cannot be printed for dispatch.");
      return;
    }

    const addr = order.shipping_address;
    const itemsHtml = (order.items || [])
      .map((item) => {
        const unit =
          item.selling_unit === "per_metre"
            ? "m"
            : item.selling_unit === "set"
            ? "set"
            : "pc";
        const color = item.fabric_details?.color || "Standard";
        const width = item.fabric_details?.width || "";
        return `
          <tr>
            <td style="padding:6px;border:1px solid #000;font-weight:700;">${item.product_title}</td>
            <td style="padding:6px;border:1px solid #000;">${color}${width ? ` / ${width}` : ""}</td>
            <td style="padding:6px;border:1px solid #000;font-weight:700;text-align:center;">${item.quantity} ${unit}</td>
          </tr>
        `;
      })
      .join("");

    const win = window.open("", "_blank", "width=460,height=680");
    if (!win) return;

    win.document.write(`
      <html>
        <head>
          <title>Packing Label — ${order.order_number}</title>
          <style>
            body { font-family: Arial, sans-serif; color: #000; background: #FFF; padding: 16px; margin: 0; font-size: 12px; }
            .box { border: 2px solid #000; padding: 12px; }
            .row { display: flex; justify-content: space-between; align-items: center; }
            .pin { border: 2px solid #000; padding: 6px 12px; font-size: 18px; font-weight: 800; letter-spacing: 2px; display: inline-block; margin-top: 8px; }
            table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 11px; }
            th { background: #F1F5F9; border: 1px solid #000; padding: 6px; text-align: left; }
          </style>
        </head>
        <body>
          <div class="box">
            <div class="row" style="border-bottom:2px solid #000;padding-bottom:8px;margin-bottom:10px;">
              <div>
                <div style="font-size:18px;font-weight:900;letter-spacing:2px;">FAB BASIC</div>
                <div style="font-size:9px;letter-spacing:1.5px;">PREPAID DISPATCH LABEL</div>
              </div>
              <div style="text-align:right;">
                <div style="font-weight:700;font-family:monospace;font-size:13px;">${order.order_number}</div>
                <div style="font-size:10px;">${order.tracking_carrier || "Insured Courier"}</div>
                ${order.tracking_number ? `<div style="font-family:monospace;font-weight:700;">AWB: ${order.tracking_number}</div>` : ""}
              </div>
            </div>

            <div>
              <div style="font-size:10px;text-transform:uppercase;font-weight:700;margin-bottom:4px;">SHIP TO:</div>
              <div style="font-size:14px;font-weight:800;">${order.customer_name}</div>
              <div>${addr?.addressLine1 || ""}</div>
              ${addr?.addressLine2 ? `<div>${addr.addressLine2}</div>` : ""}
              <div>${addr?.city || ""}, ${addr?.state || ""}</div>
              <div style="margin-top:4px;font-weight:700;">Phone: ${order.customer_phone}</div>
              <div class="pin">PIN: ${addr?.postalCode || "N/A"}</div>
            </div>

            <table>
              <thead>
                <tr>
                  <th>ITEM</th>
                  <th>COLOR / WIDTH</th>
                  <th style="text-align:center;">QTY</th>
                </tr>
              </thead>
              <tbody>${itemsHtml}</tbody>
            </table>
          </div>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  // Verified Paid & Non-Cancelled metrics (matches Admin Dashboard to the exact rupee)
  const verifiedOrders = orders.filter(
    (o) => o.payment_status === "paid" && o.order_status !== "cancelled"
  );
  const verifiedRevenue = verifiedOrders.reduce(
    (sum, o) => sum + Number(o.total_amount || 0),
    0
  );

  return (
    <div className="space-y-6">
      
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-serif text-slate-900 font-light">
            Customer Orders &amp; Fulfillment
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Verified Paid Orders: <strong>{verifiedOrders.length}</strong> • Verified Revenue:{" "}
            <strong>₹{verifiedRevenue.toLocaleString("en-IN")}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleSyncAllPending}
            disabled={syncingAll}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-navy hover:bg-navy-deep text-gold text-xs uppercase tracking-luxury font-semibold rounded shadow-sm transition-colors disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingAll ? "animate-spin" : ""}`} />
            <span>{syncingAll ? "Syncing Razorpay..." : "Sync Payments"}</span>
          </button>

          <button
            onClick={handleSendTestEmail}
            disabled={sendingTestEmail}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold rounded shadow-2xs transition-colors disabled:opacity-60"
          >
            <Mail className={`w-3.5 h-3.5 text-gold ${sendingTestEmail ? "animate-pulse" : ""}`} />
            <span>{sendingTestEmail ? "Sending Preview..." : "Send Test Email"}</span>
          </button>

          <button
            onClick={handleExportDispatchCsv}
            className="inline-flex items-center gap-2 px-3.5 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-xs font-semibold rounded shadow-2xs transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-navy" />
            <span>Export Dispatch CSV</span>
          </button>
        </div>
      </div>

      {syncMessage && (
        <div className="p-3.5 bg-blue-50 border border-blue-200 text-blue-800 text-xs rounded-md flex items-center justify-between gap-3">
          <span>{syncMessage}</span>
          <button onClick={() => setSyncMessage(null)} className="text-blue-500 hover:text-blue-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Orders List */}
      <div className="bg-white border border-slate-200 rounded-lg shadow-sm overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs text-slate-600">
          <thead className="bg-slate-50 text-[11px] uppercase tracking-wider font-semibold text-slate-500">
            <tr>
              <th className="py-3.5 px-4">Order #</th>
              <th className="py-3.5 px-4">Customer</th>
              <th className="py-3.5 px-4">Total Amount</th>
              <th className="py-3.5 px-4">Payment</th>
              <th className="py-3.5 px-4">Fulfillment</th>
              <th className="py-3.5 px-4">Date (IST)</th>
              <th className="py-3.5 px-4 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {orders.length === 0 && !loading && (
              <tr>
                <td colSpan={7} className="py-12 text-center text-slate-400">
                  <ShoppingBag className="w-8 h-8 text-gold/40 mx-auto mb-2" />
                  <p className="text-sm text-slate-600">No orders placed yet</p>
                  <p className="text-[11px] text-slate-400">
                    Live client orders placed on the storefront will appear here instantly.
                  </p>
                </td>
              </tr>
            )}

            {orders.map((o) => {
              const paymentBadge =
                o.payment_status === "paid"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : o.payment_status === "failed"
                  ? "bg-red-50 text-red-700 border-red-200"
                  : o.payment_status === "refunded"
                  ? "bg-slate-100 text-slate-700 border-slate-300"
                  : "bg-amber-50 text-amber-700 border-amber-200";

              const fulfillmentBadge =
                o.order_status === "delivered"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : o.order_status === "shipped"
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : o.order_status === "cancelled"
                  ? "bg-red-50 text-red-700 border-red-200"
                  : o.order_status === "confirmed" || o.order_status === "processing"
                  ? "bg-navy/5 text-navy border-navy/20"
                  : "bg-slate-100 text-slate-600 border-slate-200";

              return (
                <tr key={o.id} className="hover:bg-slate-50/80 transition-colors">
                  <td className="py-3.5 px-4 font-mono font-bold text-navy whitespace-nowrap">
                    {o.order_number}
                  </td>
                  <td className="py-3.5 px-4">
                    <span className="font-semibold text-slate-900 block">
                      {o.customer_name}
                    </span>
                    <span className="text-[11px] text-slate-400 block">
                      {o.customer_email}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                    ₹{Number(o.total_amount).toLocaleString("en-IN")}
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${paymentBadge}`}
                    >
                      {getPaymentStatusLabel(o.payment_status)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-semibold uppercase border ${fulfillmentBadge}`}
                    >
                      {getOrderStatusLabel(o.order_status)}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-slate-500 whitespace-nowrap">
                    {new Date(o.created_at).toLocaleDateString("en-IN", {
                      timeZone: "Asia/Kolkata",
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {o.payment_status !== "paid" && o.razorpay_order_id && (
                        <button
                          onClick={() => handleCheckOrderPaid(o.id)}
                          disabled={checkingOrderId === o.id}
                          className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 text-[11px] font-semibold rounded inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                          title="Query Razorpay API directly to check if payment succeeded"
                        >
                          {checkingOrderId === o.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-3 h-3" />
                          )}
                          <span>Check Paid</span>
                        </button>
                      )}

                      <button
                        onClick={() => setSelectedOrder(o)}
                        className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium rounded inline-flex items-center gap-1.5 transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>

                      {(o.payment_status !== "paid" || o.order_status === "cancelled") && (
                        <button
                          onClick={() => handleDeleteOrder(o)}
                          className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded transition-colors"
                          title="Delete unpaid or cancelled order"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-2xl w-full border border-slate-200 max-h-[90vh] overflow-y-auto">
            
            <div className="p-6 border-b border-slate-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <span className="text-xs uppercase tracking-luxury text-gold font-bold">
                  Order Details
                </span>
                <h2 className="text-xl font-mono font-bold text-navy">
                  {selectedOrder.order_number}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                {selectedOrder.payment_status === "paid" &&
                  selectedOrder.order_status !== "cancelled" && (
                    <button
                      onClick={() => handlePrintPackingSlip(selectedOrder)}
                      className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded inline-flex items-center gap-1.5 transition-colors"
                    >
                      <Printer className="w-3.5 h-3.5" />
                      <span>Print Label</span>
                    </button>
                  )}
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="p-1 text-slate-400 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6 text-xs text-slate-600">
              
              {/* Customer Info */}
              <div className="bg-slate-50 p-4 rounded border border-slate-200 space-y-1">
                <p className="font-semibold text-slate-900 text-sm">
                  {selectedOrder.customer_name}
                </p>
                <p>Email: {selectedOrder.customer_email}</p>
                <p>Phone: {selectedOrder.customer_phone}</p>
                {selectedOrder.razorpay_payment_id && (
                  <p className="font-mono text-[11px] text-emerald-700">
                    Razorpay Payment ID: {selectedOrder.razorpay_payment_id}
                  </p>
                )}
                {selectedOrder.razorpay_order_id && (
                  <p className="font-mono text-[11px] text-slate-500">
                    Razorpay Order ID: {selectedOrder.razorpay_order_id}
                  </p>
                )}
                {selectedOrder.shipping_address && (
                  <p className="pt-2 text-slate-700 border-t border-slate-200 mt-2">
                    <strong>Delivery Address:</strong> {selectedOrder.shipping_address.addressLine1},{" "}
                    {selectedOrder.shipping_address.addressLine2
                      ? `${selectedOrder.shipping_address.addressLine2}, `
                      : ""}
                    {selectedOrder.shipping_address.city}, {selectedOrder.shipping_address.state} —{" "}
                    <strong>{selectedOrder.shipping_address.postalCode}</strong>
                  </p>
                )}
                {selectedOrder.notes && (
                  <div
                    className={`mt-2 p-2.5 rounded text-[11px] border whitespace-pre-line ${
                      selectedOrder.notes.includes("OVERSELL") ||
                      selectedOrder.notes.includes("SHORTAGE")
                        ? "bg-red-50 border-red-300 text-red-800 font-semibold"
                        : "bg-amber-50 border-amber-200 text-amber-800"
                    }`}
                  >
                    {selectedOrder.notes}
                  </div>
                )}
              </div>

              {/* Items List with Thumbnails & Fabric Specs */}
              <div>
                <h3 className="font-semibold text-slate-900 mb-2">
                  Fabric Items Ordered:
                </h3>
                <div className="border border-slate-200 rounded divide-y divide-slate-200">
                  {(selectedOrder.items || []).map((item, idx) => {
                    const unitWord =
                      item.selling_unit === "per_metre"
                        ? "metres"
                        : item.selling_unit === "set"
                        ? "set(s)"
                        : "pc(s)";

                    return (
                      <div key={idx} className="p-3 flex items-center gap-3.5 justify-between">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="relative w-12 h-14 bg-slate-100 rounded border border-slate-200 overflow-hidden flex-shrink-0 flex items-center justify-center">
                            {item.product_image ? (
                              <Image
                                src={item.product_image}
                                alt={item.product_title}
                                fill
                                className="object-cover"
                              />
                            ) : (
                              <span className="text-[10px] font-serif text-slate-400">FB</span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 text-sm truncate">
                              {item.product_title}
                            </p>
                            {(item.fabric_details?.color ||
                              item.fabric_details?.width ||
                              item.fabric_details?.composition) && (
                              <p className="text-[11px] text-slate-500">
                                {[
                                  item.fabric_details?.color
                                    ? `Color: ${item.fabric_details.color}`
                                    : null,
                                  item.fabric_details?.width,
                                  item.fabric_details?.composition,
                                ]
                                  .filter(Boolean)
                                  .join(" • ")}
                              </p>
                            )}
                            <p className="text-slate-600 mt-0.5">
                              {item.quantity} {unitWord} @ ₹
                              {Number(item.unit_price).toLocaleString("en-IN")}
                            </p>
                          </div>
                        </div>
                        <span className="font-bold text-slate-900 text-sm whitespace-nowrap">
                          ₹{Number(item.total_price).toLocaleString("en-IN")}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Totals */}
              <div className="space-y-1 border-t border-slate-200 pt-3 text-right">
                <p>Items Subtotal: ₹{Number(selectedOrder.subtotal).toLocaleString("en-IN")}</p>
                {Number(selectedOrder.discount_amount || 0) > 0 && (
                  <p className="text-emerald-700">
                    Discount: - ₹{Number(selectedOrder.discount_amount).toLocaleString("en-IN")}
                  </p>
                )}
                <p>Shipping: ₹{Number(selectedOrder.shipping_fee).toLocaleString("en-IN")}</p>
                <p className="text-base font-bold text-slate-900 pt-1 border-t border-slate-200">
                  {selectedOrder.payment_status === "paid" ? "Total Paid" : "Total Payable"}: ₹
                  {Number(selectedOrder.total_amount).toLocaleString("en-IN")}
                </p>
              </div>

              {/* Status Update Controls */}
              <div className="bg-slate-50 p-4 rounded border border-slate-200 space-y-4">
                <h4 className="font-semibold text-slate-900">
                  Update Order Fulfillment &amp; Tracking
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Fulfillment Status
                    </label>
                    <select
                      defaultValue={selectedOrder.order_status}
                      id="orderStatusSelect"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-xs"
                    >
                      <option value="placed">Placed (Unpaid / New)</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="processing">Cutting &amp; Processing</option>
                      <option value="shipped">Shipped</option>
                      <option value="delivered">Delivered</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Payment Status
                    </label>
                    <select
                      defaultValue={selectedOrder.payment_status}
                      id="paymentStatusSelect"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-xs"
                    >
                      <option value="pending">Pending</option>
                      <option value="paid">Paid</option>
                      <option value="failed">Failed</option>
                      <option value="refunded">Refunded</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Courier Carrier
                    </label>
                    <input
                      type="text"
                      id="carrierInput"
                      defaultValue={selectedOrder.tracking_carrier || ""}
                      placeholder="e.g. India Post Speed Post / DTDC / Blue Dart"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">
                      Tracking Number / AWB
                    </label>
                    <input
                      type="text"
                      id="trackingInput"
                      defaultValue={selectedOrder.tracking_number || ""}
                      placeholder="e.g. EM123456789IN"
                      className="w-full px-3 py-1.5 bg-white border border-slate-300 rounded text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    disabled={statusUpdateLoading}
                    onClick={() => {
                      const orderStatus = (
                        document.getElementById("orderStatusSelect") as HTMLSelectElement
                      ).value;
                      const paymentStatus = (
                        document.getElementById("paymentStatusSelect") as HTMLSelectElement
                      ).value;
                      const carrier = (
                        document.getElementById("carrierInput") as HTMLInputElement
                      ).value;
                      const tracking = (
                        document.getElementById("trackingInput") as HTMLInputElement
                      ).value;

                      handleUpdateStatus(
                        selectedOrder.id,
                        orderStatus,
                        paymentStatus,
                        carrier,
                        tracking
                      );
                    }}
                    className="px-4 py-2 bg-navy hover:bg-navy-deep text-white text-xs font-semibold rounded shadow transition-colors flex items-center gap-2"
                  >
                    {statusUpdateLoading ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-gold" />
                        <span>Updating...</span>
                      </>
                    ) : (
                      <span>Save Order Updates</span>
                    )}
                  </button>
                </div>
              </div>

            </div>

          </div>
        </div>
      )}

    </div>
  );
}
