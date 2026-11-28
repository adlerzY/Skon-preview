"use client";

import { useEffect, useState } from "react";
import { useHeaderViewer } from "@/components/Header/HeaderViewerProvider";
import FollowCategoryButton from "./FollowCategoryButton";

export default function FollowCategoryButtonAsync({
  categoryId,
  initialFollowerCount,
}: {
  categoryId: number;
  initialFollowerCount: number;
}) {
  const { user, loading } = useHeaderViewer();
  const hasUser = Boolean(user);
  const [isFollowing, setIsFollowing] = useState(false);

  useEffect(() => {
    if (!hasUser) {
      setIsFollowing(false);
      return;
    }
    const controller = new AbortController();
    fetch(`/api/blog/follow/status?categoryId=${categoryId}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (typeof data?.isFollowing === "boolean") setIsFollowing(data.isFollowing);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [categoryId, hasUser]);

  return (
    <FollowCategoryButton
      key={`${categoryId}:${isFollowing ? "1" : "0"}`}
      categoryId={categoryId}
      initialFollowerCount={initialFollowerCount}
      isLoggedIn={hasUser || loading}
      initialIsFollowing={isFollowing}
    />
  );
}