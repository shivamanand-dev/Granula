import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("Log in", "Log in to your Granula account.", true);

﻿import AuthScreen from "@/features/auth/components/AuthScreen";
import AuthForm from "@/features/auth/components/AuthForm";


export default function LoginPage() {
  return (
    <AuthScreen mode="login">
      <AuthForm mode="login" />
    </AuthScreen>
  );
}
