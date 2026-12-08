"use client";

import * as React from "react";
import { useAuth } from "@/context/auth-context";

type RazorpayResult = { razorpay_order_id: string; razorpay_payment_id: string; razorpay_signature: string };
type RazorpayOptions = {
  key: string; amount: number; currency: string; name: string; description: string; order_id: string;
  prefill: { name: string; email: string; contact: string };
  theme: { color: string };
  handler: (result: RazorpayResult) => void;
  modal: { ondismiss: () => void };
};
declare global { interface Window { Razorpay?: new (options: RazorpayOptions) => { open: () => void } } }

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://checkout.razorpay.com/v1/checkout.js"]');
    const script = existing ?? document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(Boolean(window.Razorpay));
    script.onerror = () => resolve(false);
    if (!existing) document.body.appendChild(script);
  });
}

export function ResumePrepaidPayment({ orderId }: { orderId: string }) {
  const { user } = useAuth();
  const [working, setWorking] = React.useState(false);
  const [message, setMessage] = React.useState("");

  const resume = async () => {
    if (!user || working) return;
    setWorking(true);
    setMessage("");
    let checkoutOpened = false;
    try {
      const token = await user.getIdToken();
      const leaseId = window.crypto.randomUUID();
      const response = await fetch("/api/payment/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ orderId, leaseId }),
      });
      const order = await response.json().catch(() => null);
      if (!response.ok || !order?.success) {
        setMessage(typeof order?.message === "string" ? order.message : "Payment status could not be checked. Your order remains unchanged.");
        return;
      }
      if (order.paid) {
        window.location.reload();
        return;
      }
      if (!await loadRazorpayCheckout() || !window.Razorpay) throw new Error("Secure checkout could not be loaded. Please try again.");
      new window.Razorpay({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        name: "Koshi Fresh",
        description: "Resume order payment",
        order_id: order.razorpayOrderId,
        prefill: { name: user.displayName || "", email: user.email || "", contact: user.phoneNumber || "" },
        theme: { color: "#214c38" },
        handler: (result) => {
          void (async () => {
            const verified = await fetch("/api/payment/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
              body: JSON.stringify({ orderId, leaseId, ...result }),
            });
            const body = await verified.json().catch(() => null);
            if (verified.ok && body?.success) window.location.reload();
            else setMessage(typeof body?.message === "string" ? body.message : "Payment confirmation is pending. Check your order before trying again.");
          })().catch(() => setMessage("Payment confirmation is pending. Check your order before trying again.")).finally(() => setWorking(false));
        },
        modal: { ondismiss: () => {
          setWorking(false);
          setMessage("Payment window closed. Your order remains unpaid; you can safely resume this payment.");
          void fetch("/api/payment/razorpay/release", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
            body: JSON.stringify({ orderId, leaseId }),
          });
        } },
      }).open();
      checkoutOpened = true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not resume payment. Please try again.");
    } finally {
      if (!checkoutOpened) setWorking(false);
    }
  };

  return <div className="mt-4">
    <button type="button" onClick={() => void resume()} disabled={working} className="min-h-11 rounded-xl bg-forest px-4 py-2 text-sm font-semibold text-white disabled:opacity-60">
      {working ? "Checking payment…" : "Resume / Retry Payment"}
    </button>
    {message && <p role="status" className="mt-2 text-sm text-amber-800">{message}</p>}
  </div>;
}
