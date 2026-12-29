// Browser-only request accounting; each operation can finish only once.
let pending = 0;
const listeners = new Set();

function notify() {
  for (const listener of listeners) listener(pending);
}

export function beginLoading() {
  if (typeof window === "undefined") return () => {};
  pending += 1;
  notify();
  let finished = false;
  return () => {
    if (finished) return;
    finished = true;
    pending -= 1;
    notify();
  };
}

export function subscribeLoading(listener) {
  listeners.add(listener);
  listener(pending);
  return () => listeners.delete(listener);
}
