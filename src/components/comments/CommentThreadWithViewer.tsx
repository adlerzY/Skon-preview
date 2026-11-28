"use client";

import type { ComponentProps } from "react";
import { useHeaderViewer } from "@/components/Header/HeaderViewerProvider";
import CommentThread from "./CommentThread";

type Props = Omit<ComponentProps<typeof CommentThread>, "isLoggedIn" | "isStaff">;

export default function CommentThreadWithViewer(props: Props) {
  const { user, loading } = useHeaderViewer();
  return <CommentThread {...props} isLoggedIn={Boolean(user) || loading} isStaff={Boolean(user?.isStaff)} />;
}