import Brand from "@/components/layout/Brand";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import AuthVisualPanel from "./AuthVisualPanel";

export default function AuthScreen({ children, mode }) {
  return (
    <div className="auth-shell">
      <div className="auth-main-panel">
        <header className="auth-topbar">
          <Brand />
          <Link className="auth-back" href="/">
            <ArrowLeft className="ui-icon" size={15} aria-hidden="true" /> Back
            to home
          </Link>
        </header>
        <main className="auth-content">{children}</main>
        <div className="auth-bottom">
          A better way to value digital creativity.
        </div>
      </div>
      <AuthVisualPanel mode={mode} />
    </div>
  );
}
