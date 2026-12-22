import { BRAND } from "@/config/brand.config";
import AuthScreen from "@/features/auth/components/AuthScreen";
import AuthForm from "@/features/auth/components/AuthForm";

export const metadata = {
  title: `Create an account | ${BRAND.name}`,
  robots: { index: false, follow: false },
};

export default function SignupPage() {
  return (
    <AuthScreen mode="signup">
      <AuthForm mode="signup" />
    </AuthScreen>
  );
}
