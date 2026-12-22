import { BRAND } from "@/config/brand.config";
import AuthScreen from "@/features/auth/components/AuthScreen";
import AuthForm from "@/features/auth/components/AuthForm";

export const metadata = {
  title: `Log in | ${BRAND.name}`,
  robots: { index: false, follow: false },
};

export default function LoginPage() {
  return (
    <AuthScreen mode="login">
      <AuthForm mode="login" />
    </AuthScreen>
  );
}
