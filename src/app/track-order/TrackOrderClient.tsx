"use client";

import React, { useState, useEffect } from "react";
import { Search, Clock, ArrowRight } from "lucide-react";
import OrderStatusClient from "@/app/order-success/OrderStatusClient";

interface SavedOrderRef {
  orderNumber: string;
  total?: number;
  createdAt?: string;
}

export default function TrackOrderClient({ initialOrder = "" }: { initialOrder?: string }) {
  const [input, setInput] = useState(initialOrder);
  const [activeOrder, setActiveOrder] = useState(initialOrder);
  const [recentOrders, setRecentOrders] = useState<SavedOrderRef[]>([]);

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("fab_basic_recent_orders") || "[]");
      if (Array.isArray(saved)) {
        setRecentOrders(saved.filter((x) => x && typeof x.orderNumber === "string"));
      }
    } catch {}
  }, []);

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
          Enter your FAB BASIC order number to view live payment verification, cutting status, and courier tracking details — synced live with our atelier.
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

        {/* Saved Recent Orders on This Device */}
        {recentOrders.length > 0 && (
          <div className="pt-4 text-left">
            <p className="text-[11px] uppercase tracking-luxury text-charcoal/70 font-semibold mb-2 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-gold" />
              <span>Your Recent Orders on This Device</span>
            </p>
            <div className="flex flex-wrap gap-2">
              {recentOrders.map((ord) => {
                const isSelected = activeOrder === ord.orderNumber;
                return (
                  <button
                    key={ord.orderNumber}
                    type="button"
                    onClick={() => {
                      setInput(ord.orderNumber);
                      setActiveOrder(ord.orderNumber);
                    }}
                    className={`px-3 py-1.5 rounded border text-xs font-mono flex items-center gap-1.5 transition-colors ${
                      isSelected
                        ? "bg-navy text-gold border-navy font-bold shadow-xs"
                        : "bg-white text-navy border-beige-border hover:border-gold"
                    }`}
                  >
                    <span>{ord.orderNumber}</span>
                    {typeof ord.total === "number" && (
                      <span className="text-[10px] opacity-75">
                        (₹{Number(ord.total).toLocaleString("en-IN")})
                      </span>
                    )}
                    <ArrowRight className="w-3 h-3 opacity-60" />
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {activeOrder && (
        <OrderStatusClient key={activeOrder} orderNumber={activeOrder} initialRecheck />
      )}
    </div>
  );
}
