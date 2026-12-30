import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata("Create an account", "Join Granula to discover and monetize creative content.", true);

﻿import AuthScreen from "@/features/auth/components/AuthScreen";
import AuthForm from "@/features/auth/components/AuthForm";


export default function SignupPage() {
  return (
    <AuthScreen mode="signup">
      <AuthForm mode="signup" />
    </AuthScreen>
  );
}
