"use client";

import { useSearchParams } from "next/navigation";

const portalCopy = {
  admin: {
    title: "Admin sign in",
    description:
      "Sign in with your administrator account to manage staff, menu, and settings.",
  },
  staff: {
    title: "Reception sign in",
    description:
      "Sign in with your staff account to manage tables, guest sessions, and billing.",
  },
  kitchen: {
    title: "Kitchen sign in",
    description:
      "Sign in with your kitchen account to view and update incoming food orders.",
  },
} as const;

export function LoginHeader() {
  const searchParams = useSearchParams();
  const portal = searchParams.get("portal");
  const copy =
    portal && portal in portalCopy
      ? portalCopy[portal as keyof typeof portalCopy]
      : {
          title: "Staff sign in",
          description:
            "Sign in with an account provided by the restaurant administrator.",
        };

  return (
    <>
      <h1 className="mt-8 text-2xl font-semibold tracking-tight">
        {copy.title}
      </h1>
      <p className="mt-2 text-sm leading-6 text-muted-foreground">
        {copy.description}
      </p>
    </>
  );
}
