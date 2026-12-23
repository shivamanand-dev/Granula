"use server";
import { getSession } from "@/features/auth/services/session";
import { getLibraryPosts, getLibrarySummary } from "./library.service";

export async function loadLibrary(options) {
  const session = await getSession();
  if (!session?.user) throw new Error("Sign in to view your library.");
  return { ...getLibraryPosts(options), summary: getLibrarySummary() };
}
