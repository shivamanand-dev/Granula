import ProfilePage from "@/features/profile/ProfilePage";
import "@/features/profile/profile.css";

export const metadata = {
  title: "My Profile | Granula",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <ProfilePage />;
}
