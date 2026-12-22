import { BRAND } from "@/config/brand.config";
import { getSession } from "@/features/auth/services/session";
import { getExploreFeed } from "@/features/explore/services/explore.service";
import ExplorePage from "@/features/explore/components/ExplorePage";

export const metadata = {
  title: `Explore | ${BRAND.name}`,
  description: `Discover stories, images and creative perspectives worth unlocking on ${BRAND.name}.`,
};

export default async function Page() {
  const session = await getSession();
  const authenticated = Boolean(session?.user);
  const initial = getExploreFeed({ authenticated });
  return <ExplorePage initial={initial} authenticated={authenticated} />;
}
