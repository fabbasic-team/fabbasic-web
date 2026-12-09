"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Script from "next/script";
import { ShieldCheck, Lock, Loader2, AlertCircle } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { ShippingAddress } from "@/types";

declare global {
  interface Window {
    Razorpay: any;
  }
}

export default function CheckoutPage() {
  const router = useRouter();
  const { cart, subtotal, clearCart } = useCart();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freeShippingThreshold, setFreeShippingThreshold] = useState(2999);
  const [standardShippingFee, setStandardShippingFee] = useState(199);

  const [address, setAddress] = useState<ShippingAddress>({
    fullName: "",
    email: "",
    phone: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    state: "",
    postalCode: "",
    country: "India",
  });

  useEffect(() => {
    fetch("/api/settings/public")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data) {
          if (typeof data.free_shipping_threshold === "number") {
            setFreeShippingThreshold(data.free_shipping_threshold);
          }
          if (typeof data.standard_shipping_fee === "number") {
            setStandardShippingFee(data.standard_shipping_fee);
          }
        }
      })
      .catch(() => {});
  }, []);

  const shippingFee =
    subtotal >= freeShippingThreshold || subtotal === 0 ? 0 : standardShippingFee;
  const finalTotal = Number((subtotal + shippingFee).toFixed(2));

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setAddress({ ...address, [e.target.name]: e.target.value });
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cart.length) return;

    setLoading(true);
    setError(null);

    try {
      // 1. Create order on server (prices, stock & shipping computed server-side)
      const res = await fetch("/api/orders/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: address,
          items: cart,
        }),
      });

      const orderData = await res.json();
      if (!res.ok) {
        throw new Error(orderData.error || "Failed to initialize order");
      }

      const { orderNumber, razorpayOrderId, razorpayKeyId, amountPaise } = orderData;

      // Remember this order locally so customer can view it anytime under /track-order
      try {
        const key = "fab_basic_recent_orders";
        const existing = JSON.parse(localStorage.getItem(key) || "[]");
        const nextList = [
          {
            orderNumber,
            total: orderData.amount ?? finalTotal,
            createdAt: new Date().toISOString(),
          },
          ...(Array.isArray(existing) ? existing.filter((x: any) => x?.orderNumber !== orderNumber) : []),
        ].slice(0, 10);
        localStorage.setItem(key, JSON.stringify(nextList));
      } catch {}

      // 2. Open Razorpay Checkout when active
      if (razorpayOrderId && window.Razorpay && razorpayKeyId) {
        let paymentHandled = false;

        const options = {
          key: razorpayKeyId,
          amount: amountPaise || Math.round(finalTotal * 100),
          currency: "INR",
          name: "FAB BASIC",
          description: `Order #${orderNumber} — Fabric Tailoring Cuts`,
          image: "/fab_basic_logo_transparent.png",
          order_id: razorpayOrderId,
          handler: async function (response: any) {
            paymentHandled = true;
            try {
              const verifyRes = await fetch("/api/orders/verify", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                  orderNumber,
                  razorpayOrderId: response.razorpay_order_id,
                  razorpayPaymentId: response.razorpay_payment_id,
                  razorpaySignature: response.razorpay_signature,
                }),
              });

              if (verifyRes.ok) {
                clearCart();
                router.push(`/order-success?order=${encodeURIComponent(orderNumber)}`);
              } else {
                // Keep order status honest: OrderSuccessClient will re-check live status
                router.push(
                  `/order-success?order=${encodeURIComponent(orderNumber)}&recheck=1`
                );
              }
            } catch {
              router.push(
                `/order-success?order=${encodeURIComponent(orderNumber)}&recheck=1`
              );
            }
          },
          modal: {
            ondismiss: function () {
              if (!paymentHandled) {
                // Layer 2 UPI dropout recovery: customer may have paid in UPI app and closed modal
                setLoading(false);
                router.push(
                  `/order-success?order=${encodeURIComponent(orderNumber)}&recheck=1`
                );
              }
            },
          },
          prefill: {
            name: address.fullName,
            email: address.email,
            contact: address.phone,
          },
          notes: {
            order_number: orderNumber,
          },
          theme: {
            color: "#101B35",
          },
        };

        const rzp = new window.Razorpay(options);
        rzp.on("payment.failed", async function (response: any) {
          paymentHandled = true;
          const failReason =
            response?.error?.description ||
            response?.error?.reason ||
            "Payment failed at gateway";

          // Persist payment_status = 'failed' in DB
          try {
            await fetch("/api/orders/fail", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                orderNumber,
                razorpayOrderId,
                reason: failReason,
              }),
            });
          } catch {}

          setError(`Payment failed: ${failReason}. You can retry payment safely.`);
          setLoading(false);
          router.push(`/order-success?order=${encodeURIComponent(orderNumber)}`);
        });

        rzp.open();
      } else if (razorpayOrderId && !window.Razorpay) {
        setError("Razorpay checkout script is still loading. Please click Proceed again.");
        setLoading(false);
      } else {
        // Gateway not configured — route to honest Order Status page (shows Payment Pending, never Confirmed)
        router.push(`/order-success?order=${encodeURIComponent(orderNumber)}`);
      }
    } catch (err: any) {
      console.error(err);
      setError(err.message || "An error occurred during checkout. Please try again.");
      setLoading(false);
    }
  };

  if (cart.length === 0) {
    return (
      <div className="min-h-screen bg-ivory flex flex-col justify-center items-center px-4 py-16">
        <div className="max-w-md w-full text-center space-y-4">
          <h1 className="text-3xl font-serif text-navy">Your bag is empty</h1>
          <p className="text-sm text-charcoal font-light">
            Please add fabric selections to your shopping bag before proceeding to checkout.
          </p>
          <Link
            href="/collections"
            className="inline-block px-8 py-3 bg-navy text-ivory text-xs uppercase tracking-luxury font-semibold hover:bg-gold hover:text-navy transition-colors"
          >
            Explore Collections
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />

      <div className="min-h-screen bg-ivory py-10 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          
          {/* Top Brand Bar */}
          <div className="flex items-center justify-between pb-8 mb-8 border-b border-beige-border gap-4">
            <Link href="/" className="relative w-40 sm:w-44 h-12 block">
              <Image
                src="/fab_basic_logo_transparent.png"
                alt="FAB BASIC"
                fill
                className="object-contain object-left"
              />
            </Link>
            <div className="flex items-center gap-2 text-xs text-charcoal">
              <Lock className="w-3.5 h-3.5 text-gold flex-shrink-0" />
              <span>256-Bit SSL Encrypted Bespoke Checkout</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
            
            {/* Form Column */}
            <div className="lg:col-span-7">
              <form onSubmit={handleSubmitOrder} className="space-y-8">
                
                {/* Shipping Details */}
                <div className="bg-white p-6 sm:p-8 border border-beige-border rounded-sm space-y-6">
                  <div>
                    <h2 className="text-xl font-serif text-navy font-normal">
                      Delivery &amp; Client Address
                    </h2>
                    <p className="text-xs text-charcoal/80 mt-1">
                      Where our courier partner will deliver your fabric bolts.
                    </p>
                  </div>

                  {error && (
                    <div className="p-3.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                      <span>{error}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label className="block text-xs uppercase tracking-luxury text-charcoal font-medium mb-1">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        name="fullName"
                        value={address.fullName}
                        onChange={handleInputChange}
                        required
                        placeholder="e.g. Rahul Sharma"
                        className="w-full px-4 py-2.5 bg-ivory border border-beige-border text-navy text-sm rounded focus:outline-none focus:border-gold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs uppercase tracking-luxury text-charcoal font-medium mb-1">
                        Email Address *
                      </label>
                      <input
                        type="email"
                        name="email"
                        value={address.email}
                        onChange={handleInputChange}
                        required
                        placeholder="rahul@example.com"
                        className="w-full px-4 py-2.5 bg-ivory border border-beige-border text-navy text-sm rounded focus:outline-none focus:border-gold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs uppercase tracking-luxury text-charcoal font-medium mb-1">
                        Mobile Phone *
                      </label>
                      <input
                        type="tel"
                        name="phone"
                        value={address.phone}
                        onChange={handleInputChange}
                        required
                        placeholder="+91 98765 43210"
                        className="w-full px-4 py-2.5 bg-ivory border border-beige-border text-navy text-sm rounded focus:outline-none focus:border-gold"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs uppercase tracking-luxury text-charcoal font-medium mb-1">
                        Address Line 1 *
                      </label>
                      <input
                        type="text"
                        name="addressLine1"
                        value={address.addressLine1}
                        onChange={handleInputChange}
                        required
                        placeholder="Flat / House / Suite, Street Name"
                        className="w-full px-4 py-2.5 bg-ivory border border-beige-border text-navy text-sm rounded focus:outline-none focus:border-gold"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs uppercase tracking-luxury text-charcoal font-medium mb-1">
                        Address Line 2 (Optional)
                      </label>
                      <input
                        type="text"
                        name="addressLine2"
                        value={address.addressLine2}
                        onChange={handleInputChange}
                        placeholder="Landmark, Area, Building"
                        className="w-full px-4 py-2.5 bg-ivory border border-beige-border text-navy text-sm rounded focus:outline-none focus:border-gold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs uppercase tracking-luxury text-charcoal font-medium mb-1">
                        City *
                      </label>
                      <input
                        type="text"
                        name="city"
                        value={address.city}
                        onChange={handleInputChange}
                        required
                        placeholder="Mumbai"
                        className="w-full px-4 py-2.5 bg-ivory border border-beige-border text-navy text-sm rounded focus:outline-none focus:border-gold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs uppercase tracking-luxury text-charcoal font-medium mb-1">
                        State *
                      </label>
                      <input
                        type="text"
                        name="state"
                        value={address.state}
                        onChange={handleInputChange}
                        required
                        placeholder="Maharashtra"
                        className="w-full px-4 py-2.5 bg-ivory border border-beige-border text-navy text-sm rounded focus:outline-none focus:border-gold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs uppercase tracking-luxury text-charcoal font-medium mb-1">
                        PIN Code *
                      </label>
                      <input
                        type="text"
                        name="postalCode"
                        value={address.postalCode}
                        onChange={handleInputChange}
                        required
                        pattern="[0-9]{6}"
                        title="Enter a valid 6-digit Indian PIN code"
                        placeholder="400001"
                        className="w-full px-4 py-2.5 bg-ivory border border-beige-border text-navy text-sm rounded focus:outline-none focus:border-gold"
                      />
                    </div>

                    <div>
                      <label className="block text-xs uppercase tracking-luxury text-charcoal font-medium mb-1">
                        Country
                      </label>
                      <input
                        type="text"
                        name="country"
                        value={address.country}
                        disabled
                        className="w-full px-4 py-2.5 bg-beige-subtle border border-beige-border text-navy text-sm rounded opacity-80"
                      />
                    </div>
                  </div>
                </div>

                {/* Submit / Pay Button */}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-4 bg-navy hover:bg-navy-deep text-ivory text-xs uppercase tracking-luxury font-semibold transition-all duration-300 rounded shadow-lg hover:shadow-xl flex items-center justify-center gap-3 disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-gold" />
                      <span>Initializing Secure Gateway...</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4 text-gold" />
                      <span>Proceed to Payment — ₹{finalTotal.toLocaleString("en-IN")}</span>
                    </>
                  )}
                </button>
              </form>
            </div>

            {/* Order Summary Column */}
            <div className="lg:col-span-5">
              <div className="bg-white p-6 sm:p-8 border border-beige-border rounded-sm space-y-6 sticky top-24 shadow-sm">
                <h3 className="text-lg font-serif text-navy border-b border-beige-border pb-3">
                  Fabric Order Summary ({cart.length})
                </h3>

                <div className="divide-y divide-beige-border max-h-[350px] overflow-y-auto space-y-3">
                  {cart.map((item) => {
                    const unitWord =
                      item.sellingUnit === "per_metre"
                        ? "metres"
                        : item.sellingUnit === "set"
                        ? item.quantity === 1
                          ? "set"
                          : "sets"
                        : item.quantity === 1
                        ? "piece"
                        : "pieces";

                    return (
                      <div key={item.id} className="pt-3 flex gap-4">
                        <div className="relative w-16 h-20 bg-beige-subtle flex-shrink-0 overflow-hidden border border-beige-border rounded flex items-center justify-center">
                          {item.image ? (
                            <Image
                              src={item.image}
                              alt={item.title}
                              fill
                              className="object-cover"
                            />
                          ) : (
                            <div className="w-full h-full bg-navy/5 flex items-center justify-center text-xs font-serif text-navy/40">
                              FB
                            </div>
                          )}
                        </div>
                        <div className="flex-1 text-xs">
                          <p className="font-medium text-navy line-clamp-1">{item.title}</p>
                          {item.colorName && (
                            <p className="text-[11px] text-charcoal/70 mt-0.5">
                              Color: {item.colorName}
                              {item.width ? ` • ${item.width}` : ""}
                            </p>
                          )}
                          <p className="text-charcoal/70 text-[11px] mt-0.5">
                            {item.quantity} {unitWord} @ ₹{item.price.toLocaleString("en-IN")}
                          </p>
                          <p className="font-semibold text-navy mt-1">
                            ₹{(item.price * item.quantity).toLocaleString("en-IN")}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="border-t border-beige-border pt-4 space-y-2 text-xs text-charcoal">
                  <div className="flex justify-between">
                    <span>Items Subtotal</span>
                    <span className="font-medium text-navy">₹{subtotal.toLocaleString("en-IN")}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Bespoke Insured Delivery</span>
                    <span className="font-medium text-navy">
                      {shippingFee === 0 ? (
                        <span className="text-gold font-bold">Complimentary</span>
                      ) : (
                        `₹${shippingFee.toLocaleString("en-IN")}`
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between text-base font-bold text-navy pt-2 border-t border-beige-border">
                    <span>Total Payable</span>
                    <span>₹{finalTotal.toLocaleString("en-IN")}</span>
                  </div>
                </div>

                <div className="bg-ivory p-4 border border-beige-border text-xs text-charcoal/80 space-y-2">
                  <p className="font-semibold text-navy flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-gold" />
                    Bespoke Fabric Assurance
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    All fabrics are inspected and measured by master clothiers before dispatch. Packaged in moisture-resistant protective covers.
                  </p>
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>
    </>
  );
}
