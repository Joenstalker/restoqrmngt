import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { Suspense } from "react";
import { GlobalProcessingIndicator } from "@/components/system/global-processing-indicator";
import "./globals.css";

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#263d32",
};

export const metadata: Metadata = {
  title: "Digital Menu & Table Ordering",
  description:
    "Browse the live digital menu, check available tables, and order straight from your table QR code.",
  referrer: "no-referrer",
  appleWebApp: {
    capable: true,
    title: "Digital Menu & Table Ordering",
    statusBarStyle: "default",
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${plusJakartaSans.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">
        <Suspense fallback={null}>
          <GlobalProcessingIndicator />
        </Suspense>
        {children}
      </body>
    </html>
  );
}
