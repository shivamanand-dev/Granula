"use client";
import { useLayoutEffect, useState } from "react";
import FloatingNotice from "@/components/ui/FloatingNotice";

export default function DismissibleNotice({
  children,
  onDismiss,
  hidden = false,
}) {
  const [dismissed, setDismissed] = useState(false);
  // Next.js may preserve page state while hidden; show persistent guidance on return.
  useLayoutEffect(() => () => setDismissed(false), []);
  if (dismissed || hidden) return null;
  return (
    <FloatingNotice
      tone="warning"
      onDismiss={() => {
        setDismissed(true);
        onDismiss?.();
      }}
    >
      {children}
    </FloatingNotice>
  );
}
