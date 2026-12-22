"use server";
import { getSession } from "@/features/auth/services/session";
import { getExploreFeed } from "./explore.service";

export async function loadExplorePage(options) {
  const session = await getSession();
  if (!session?.user) throw new Error("Sign in to load more posts.");
  return getExploreFeed({ ...options, authenticated: true });
}
