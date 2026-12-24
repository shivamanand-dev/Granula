"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import ImageEditor from "./ImageEditor";
import ServerImageEditor from "./ServerImageEditor";

export default function ImageEditorGate({ contentId }) {
  const { user, status, refreshUser } = useAuth();
  const router = useRouter();
  useEffect(() => {
    if (status === "guest") router.replace("/login");
  }, [status, router]);
  if (status === "error")
    return (
      <main role="alert">
        Unable to verify your session.{" "}
        <button onClick={() => refreshUser().catch(() => {})}>Try again</button>
      </main>
    );
  if (status !== "authenticated" || !user)
    return <main role="status">Checking your session...</main>;
  return contentId ? (
    <ServerImageEditor
      key={`${user.id}:${contentId}`}
      user={user}
      contentId={contentId}
    />
  ) : (
    <ImageEditor key={`${user.id}:${router.bfcacheId}`} user={user} />
  );
}
