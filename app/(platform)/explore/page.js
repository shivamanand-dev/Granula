import { BRAND } from "@/config/brand.config";
import ExplorePage from "@/features/explore/components/ExplorePage";

export const metadata = {
  title: `Explore | ${BRAND.name}`,
  description: `Discover stories, images and creative perspectives worth unlocking on ${BRAND.name}.`,
};

export default function Page() {
  return <ExplorePage />;
}
