import type { Metadata } from "next";
import { Suspense } from "react";
import { GlobalProcessingIndicator } from "@/components/system/global-processing-indicator";
import "./globals.css";

export const metadata: Metadata = {
  title: "Restaurant | Digital Menu",
  description:
    "Browse the restaurant's digital menu and explore a frontend preview.",
  referrer: "no-referrer",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">
        <Suspense fallback={null}>
          <GlobalProcessingIndicator />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
