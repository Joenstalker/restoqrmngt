"use client";

import { useEffect } from "react";
import { SystemStatusScreen } from "@/components/system/system-status-screen";

export default function AppError({
  error,
  retry,
  reset,
}: {
  error: unknown;
  retry?: () => void;
  reset?: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;

  return (
    <SystemStatusScreen
      variant="error"
      digest={digest}
      onRetry={() => (retry ?? reset)?.()}
    />
  );
}
