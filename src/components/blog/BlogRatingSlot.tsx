"use client";

import { useEffect, useState } from "react";
import { useHeaderViewer } from "@/components/Header/HeaderViewerProvider";
import BlogRating from "./BlogRating";

export default function BlogRatingSlot({
  postId,
  averageRating,
  ratingCount,
}: {
  postId: number;
  averageRating: number;
  ratingCount: number;
}) {
  const { user, loading } = useHeaderViewer();
  const hasUser = Boolean(user);
  const [myRating, setMyRating] = useState<number | null>(null);

  useEffect(() => {
    if (!hasUser) {
      setMyRating(null);
      return;
    }
    const controller = new AbortController();
    fetch(`/api/blog/rating/status?postId=${postId}`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (typeof data?.myRating === "number") setMyRating(data.myRating);
      })
      .catch(() => {});
    return () => controller.abort();
  }, [postId, hasUser]);

  return (
    <BlogRating
      key={`${postId}:${myRating ?? "none"}`}
      postId={postId}
      initialAverage={averageRating}
      initialCount={ratingCount}
      isLoggedIn={hasUser || loading}
      initialMyRating={myRating}
    />
  );
}