export function paymentTestReady(config) {
  return config?.payment_ready === true && config.payment_mode === "test" && /^rzp_test_[A-Za-z0-9]+$/.test(config.payment_key_id || "");
}
export function loadTestCheckout() {
  if (typeof window.Razorpay === "function") return Promise.resolve();
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => typeof window.Razorpay === "function" ? resolve() : reject(new Error("Checkout unavailable."));
    script.onerror = () => reject(new Error("Checkout could not be loaded."));
    document.head.appendChild(script);
  });
}
