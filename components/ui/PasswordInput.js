"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import Input from "./Input";

export default function PasswordInput(props) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      {...props}
      type={visible ? "text" : "password"}
      trailing={
        <button
          type="button"
          className="auth-password-toggle"
          disabled={props.disabled}
          onClick={() => setVisible(!visible)}
          aria-label={
            visible
              ? `Hide ${props.label.toLowerCase()}`
              : `Show ${props.label.toLowerCase()}`
          }
          aria-pressed={visible}
        >
          {visible ? (
            <EyeOff className="ui-icon" size={18} aria-hidden="true" />
          ) : (
            <Eye className="ui-icon" size={18} aria-hidden="true" />
          )}
        </button>
      }
    />
  );
}
