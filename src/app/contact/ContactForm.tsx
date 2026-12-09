"use client";

import React, { useState } from "react";
import { Loader2, CheckCircle2, AlertCircle } from "lucide-react";

export default function ContactForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [feedback, setFeedback] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus("submitting");
    setFeedback("");

    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, message }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit inquiry");
      }

      setStatus("success");
      setFeedback(data.message);
      setName("");
      setEmail("");
      setMessage("");
    } catch (err: any) {
      setStatus("error");
      setFeedback(err.message || "Could not send message. Please try again.");
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 text-xs">
      {status === "success" && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{feedback}</span>
        </div>
      )}

      {status === "error" && (
        <div className="p-3 bg-red-50 border border-red-200 text-red-700 rounded flex items-start gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>{feedback}</span>
        </div>
      )}

      <div>
        <label className="block uppercase tracking-subtle font-medium text-charcoal mb-1">
          Your Name
        </label>
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
          placeholder="Enter your name"
          className="w-full px-3.5 py-2.5 bg-ivory border border-beige-border rounded focus:outline-none focus:border-gold"
        />
      </div>

      <div>
        <label className="block uppercase tracking-subtle font-medium text-charcoal mb-1">
          Email Address
        </label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          placeholder="name@example.com"
          className="w-full px-3.5 py-2.5 bg-ivory border border-beige-border rounded focus:outline-none focus:border-gold"
        />
      </div>

      <div>
        <label className="block uppercase tracking-subtle font-medium text-charcoal mb-1">
          Message / Tailoring Query
        </label>
        <textarea
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          required
          placeholder="Tell us about the garment you are planning to tailor..."
          className="w-full px-3.5 py-2.5 bg-ivory border border-beige-border rounded focus:outline-none focus:border-gold"
        />
      </div>

      <button
        type="submit"
        disabled={status === "submitting"}
        className="w-full py-3 bg-navy hover:bg-navy-deep text-ivory uppercase tracking-luxury font-semibold rounded shadow transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
      >
        {status === "submitting" ? (
          <>
            <Loader2 className="w-4 h-4 animate-spin text-gold" />
            <span>Sending Inquiry...</span>
          </>
        ) : (
          <span>Submit Inquiry</span>
        )}
      </button>
    </form>
  );
}
