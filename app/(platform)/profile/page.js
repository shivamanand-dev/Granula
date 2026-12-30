import { pageMetadata } from "@/lib/metadata";
import ProfilePage from "@/features/profile/ProfilePage";
import "@/features/profile/profile.css";

export const metadata = pageMetadata("My Profile", "Manage your Granula profile.", true);


export default function Page() {
  return <ProfilePage />;
}
