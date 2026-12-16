"use client";

import { useEffect } from "react";
import "./globals.css";
import { SystemStatusScreen } from "@/components/system/system-status-screen";

export default function GlobalError({
  error,
  reset,
}: {
  error: unknown;
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  const digest =
    error instanceof Error && "digest" in error && typeof error.digest === "string"
      ? error.digest
      : undefined;

  return (
    <html lang="en">
      <body className="antialiased">
        <SystemStatusScreen
          variant="error"
          digest={digest}
          onRetry={() => reset()}
        />
      </body>
    </html>
  );
}
