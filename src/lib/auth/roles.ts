export const appRoles = ["admin", "staff", "kitchen"] as const;

export type AppRole = (typeof appRoles)[number];

export type UserProfile = {
  id: string;
  full_name: string;
  email: string;
  role: AppRole;
  is_active: boolean;
};

export const roleHomes: Record<AppRole, string> = {
  admin: "/admin",
  staff: "/staff",
  kitchen: "/kitchen",
};
