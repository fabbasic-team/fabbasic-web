"use client";

import React, { useState } from "react";
import { Search } from "lucide-react";
import OrderStatusClient from "@/app/order-success/OrderStatusClient";

export default function TrackOrderClient({ initialOrder = "" }: { initialOrder?: string }) {
  const [input, setInput] = useState(initialOrder);
  const [activeOrder, setActiveOrder] = useState(initialOrder);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = input.trim().toUpperCase();
    if (cleaned) {
      setActiveOrder(cleaned);
    }
  };

  return (
    <div className="space-y-10">
      <div className="text-center max-w-xl mx-auto space-y-3">
        <p className="text-xs uppercase tracking-luxury text-gold font-semibold">
          CLIENT ORDER CONCIERGE
        </p>
        <h1 className="text-3xl sm:text-5xl font-serif text-navy font-light">
          Track Your Order
        </h1>
        <div className="w-12 h-[1px] bg-gold mx-auto my-3" />
        <p className="text-sm text-charcoal font-light">
          Enter your FAB BASIC order number to view live payment verification, cutting status, and courier tracking details.
        </p>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3 pt-4">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-charcoal/50 absolute left-3.5 top-3.5" />
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="e.g. FB-2026-12345678"
              required
              className="w-full pl-10 pr-4 py-3 bg-white border border-beige-border text-navy text-sm font-mono rounded focus:outline-none focus:border-gold"
            />
          </div>
          <button
            type="submit"
            className="px-7 py-3 bg-navy hover:bg-navy-deep text-ivory text-xs uppercase tracking-luxury font-semibold rounded shadow transition-colors whitespace-nowrap"
          >
            Track Order
          </button>
        </form>
      </div>

      {activeOrder && <OrderStatusClient key={activeOrder} orderNumber={activeOrder} initialRecheck />}
    </div>
  );
}
