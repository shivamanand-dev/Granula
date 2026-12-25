"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { BRAND } from "@/config/brand.config";
import Button from "@/components/ui/Button";
import Input from "@/components/ui/Input";
import FloatingNotice from "@/components/ui/FloatingNotice";
import PasswordInput from "@/components/ui/PasswordInput";
import { useAuth } from "@/hooks/useAuth";
import {
  PROVISIONAL_MIN_PASSWORD_LENGTH,
  validateField,
  validateForm,
} from "../utils/authValidation";

export default function AuthForm({ mode }) {
  const signup = mode === "signup";
  const router = useRouter();
  const { login, register, isAuthenticated, isLoading, status, refreshUser } =
    useAuth();
  const [values, setValues] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [returnTo, setReturnTo] = useState(null);
  const inFlight = useRef(false);

  useEffect(() => {
    if (isAuthenticated && returnTo !== null)
      router.replace(returnTo || "/explore");
  }, [isAuthenticated, returnTo, router]);

  useEffect(() => {
    const value = new URLSearchParams(window.location.search).get("returnTo");
    if (!value || !value.startsWith("/") || value.startsWith("//")) {
      queueMicrotask(() => setReturnTo(""));
      return;
    }
    const destination = new URL(value, window.location.origin);
    if (
      destination.origin !== window.location.origin ||
      (destination.pathname !== "/explore" &&
        !/^\/content\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          destination.pathname,
        ))
    ) {
      queueMicrotask(() => setReturnTo(""));
      return;
    }
    const section = destination.searchParams.get("section");
    const safeSearch =
      destination.pathname === "/explore"
        ? destination.search
        : section &&
            /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              section,
            )
          ? `?section=${section}`
          : "";
    queueMicrotask(() => setReturnTo(`${destination.pathname}${safeSearch}`));
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;
    const next = { ...values, [name]: value };
    setValues(next);
    setServerError("");
    setErrors((current) => {
      const updated = { ...current };
      if (current[name]) updated[name] = validateField(name, value, next, mode);
      if (name === "password" && current.confirmPassword)
        updated.confirmPassword = validateField(
          "confirmPassword",
          next.confirmPassword,
          next,
          mode,
        );
      return updated;
    });
  }

  function handleBlur(event) {
    const { name, value } = event.target;
    setErrors((current) => ({
      ...current,
      [name]: validateField(name, value, values, mode),
    }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (inFlight.current) return;
    const validationErrors = validateForm(values, mode);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length) {
      document
        .getElementById(`auth-${Object.keys(validationErrors)[0]}`)
        ?.focus();
      return;
    }
    inFlight.current = true;
    setSubmitting(true);
    setServerError("");
    try {
      const data = { email: values.email.trim(), password: values.password };
      if (signup) await register({ ...data, display_name: values.name.trim() });
      else await login(data);
      router.replace(returnTo || "/explore");
      router.refresh();
    } catch (error) {
      const fieldNames = {
        display_name: "name",
        email: "email",
        password: "password",
      };
      const fieldErrors = {};
      for (const detail of error.details || []) {
        const field = fieldNames[detail.field?.replace(/^\//, "")];
        if (field && detail.message) fieldErrors[field] = detail.message;
      }
      if (error.code === "EMAIL_TAKEN" && !fieldErrors.email)
        fieldErrors.email = error.message;
      setErrors(fieldErrors);
      setServerError(
        error.message || "Something went wrong. Please try again.",
      );
      const first = Object.keys(fieldErrors)[0];
      if (first) document.getElementById(`auth-${first}`)?.focus();
    } finally {
      inFlight.current = false;
      setSubmitting(false);
    }
  }

  const common = {
    onChange: handleChange,
    onBlur: handleBlur,
    disabled: submitting || isLoading || status === "error",
    required: true,
  };
  return (
    <div className="auth-form-container">
      <div className="auth-form-heading">
        <span className="eyebrow">
          <span className="eyebrow-dot" />{" "}
          {signup ? "A LITTLE MORE POSSIBILITY" : "GOOD TO SEE YOU AGAIN"}
        </span>
        <h1>{signup ? "Start something valuable." : "Welcome back."}</h1>
        <p>
          {signup
            ? `Join ${BRAND.name} and discover a better way to value creativity.`
            : `Log in to continue your ${BRAND.name} journey.`}
        </p>
      </div>
      <form className="auth-form" onSubmit={handleSubmit} noValidate>
        {signup && (
          <Input
            {...common}
            id="auth-name"
            name="name"
            label="Full name"
            placeholder="Enter your full name"
            autoComplete="name"
            value={values.name}
            error={errors.name}
          />
        )}
        <Input
          {...common}
          id="auth-email"
          name="email"
          type="email"
          label="Email address"
          placeholder="Enter your email"
          autoComplete="email"
          value={values.email}
          error={errors.email}
        />
        <PasswordInput
          {...common}
          id="auth-password"
          name="password"
          label="Password"
          placeholder={signup ? "Create a password" : "Enter your password"}
          autoComplete={signup ? "new-password" : "current-password"}
          value={values.password}
          error={errors.password}
          description={
            signup
              ? `At least ${PROVISIONAL_MIN_PASSWORD_LENGTH} characters.`
              : undefined
          }
        />
        {signup && (
          <PasswordInput
            {...common}
            id="auth-confirmPassword"
            name="confirmPassword"
            label="Confirm password"
            placeholder="Confirm your password"
            autoComplete="new-password"
            value={values.confirmPassword}
            error={errors.confirmPassword}
          />
        )}
        <div className="auth-submit-status" role="status" aria-live="polite">
          {submitting ? "Submitting..." : ""}
        </div>
        {serverError && (
          <FloatingNotice onDismiss={() => setServerError("")}>
            {serverError}
          </FloatingNotice>
        )}
        <Button
          type="submit"
          className="auth-submit"
          loading={submitting}
          disabled={isLoading || status === "error"}
          trailingIcon={ArrowRight}
        >
          {submitting ? "Please wait..." : signup ? "Create account" : "Log in"}
        </Button>
      </form>
      <p className="auth-switch">
        {signup ? "Already have an account? " : `New to ${BRAND.name}? `}
        <Link
          href={{
            pathname: signup ? "/login" : "/signup",
            ...(returnTo ? { query: { returnTo } } : {}),
          }}
        >
          {signup ? "Log in" : "Create an account"}{" "}
          <ArrowRight className="ui-icon" size={14} aria-hidden="true" />
        </Link>
      </p>
      {status === "error" && (
        <p className="auth-integration-note" role="alert">
          Unable to verify your session.{" "}
          <button type="button" onClick={() => refreshUser().catch(() => {})}>
            Try again
          </button>
        </p>
      )}
    </div>
  );
}
