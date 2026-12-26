"use client";

import { useState } from "react";
import FloatingNotice from "./FloatingNotice";

export default function DismissibleAlert({ children, tone = "error" }) {
  const [visible, setVisible] = useState(true);
  return visible ? <FloatingNotice tone={tone} onDismiss={() => setVisible(false)}>{children}</FloatingNotice> : null;
}
