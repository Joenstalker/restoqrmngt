export const appRoles = ["admin", "staff", "kitchen"] as const;

export type AppRole = (typeof appRoles)[number];

export const appPermissions = [
  "view_overview",
  "manage_staff",
  "manage_tables",
  "view_kitchen",
  "manage_menu",
  "manage_settings",
  "view_reports",
  "order_confirm",
  "order_cancel",
  "order_prepare",
  "order_ready",
  "order_serve",
  "order_payment",
  "order_complete",
] as const;

export type AppPermission = (typeof appPermissions)[number];

export const permissionDetails: Record<
  AppPermission,
  { label: string; description: string }
> = {
  view_overview: {
    label: "Overview dashboard",
    description: "View operational summary, table counts, and staff overview.",
  },
  manage_staff: {
    label: "Staff & RBAC management",
    description: "Invite employees, view profiles, and manage roles & access.",
  },
  manage_tables: {
    label: "Reception desk",
    description: "Create tables, assign dining sessions, and manage QR access.",
  },
  view_kitchen: {
    label: "Kitchen display",
    description: "View and update incoming food preparation orders.",
  },
  manage_menu: {
    label: "Menu management",
    description: "Create, edit, and upload images for menu items.",
  },
  manage_settings: {
    label: "Restaurant settings",
    description: "Configure restaurant details and service-charge rules.",
  },
  view_reports: {
    label: "Reports, transactions & logs",
    description: "View sales reports, payment transactions, and operational activity logs.",
  },
  order_confirm: {
    label: "Order: Confirm & send to kitchen",
    description: "Accept awaiting reception orders and forward them to the kitchen.",
  },
  order_cancel: {
    label: "Order: Cancel / delete pending",
    description: "Cancel or delete pending orders before they are sent to the kitchen.",
  },
  order_prepare: {
    label: "Order: Start preparing",
    description: "Move confirmed kitchen orders into the preparing stage.",
  },
  order_ready: {
    label: "Order: Mark ready to serve",
    description: "Mark preparing orders as ready for pickup/serving.",
  },
  order_serve: {
    label: "Order: Mark served",
    description: "Mark ready orders as served to the customer's table.",
  },
  order_payment: {
    label: "Order: Record payment",
    description: "Record Cash or Card payments for dining sessions.",
  },
  order_complete: {
    label: "Order: Complete & release table",
    description: "Complete served orders and auto-release the table for new guests.",
  },
};

export const defaultRolePermissions: Record<AppRole, readonly AppPermission[]> = {
  admin: appPermissions,
  staff: [
    "manage_tables",
    "view_kitchen",
    "order_confirm",
    "order_cancel",
    "order_serve",
    "order_payment",
    "order_complete",
  ],
  kitchen: ["view_kitchen", "order_prepare", "order_ready"],
};

export type UserProfile = {
  id: string;
  full_name: string;
  email: string;
  role: AppRole;
  is_active: boolean;
  permissions: AppPermission[];
  phone: string | null;
  bio: string | null;
  avatar_path: string | null;
  avatar_url: string | null;
};

export const roleHomes: Record<AppRole, string> = {
  admin: "/admin",
  staff: "/staff",
  kitchen: "/kitchen",
};

export function hasPermission(
  profile: Pick<UserProfile, "role" | "is_active" | "permissions">,
  permission: AppPermission,
): boolean {
  if (!profile.is_active) {
    return false;
  }
  if (profile.role === "admin") {
    return true;
  }
  return profile.permissions.includes(permission);
}

export function getHomeForProfile(profile: UserProfile): string {
  if (hasPermission(profile, "view_overview")) {
    return "/admin";
  }
  if (hasPermission(profile, "manage_tables")) {
    return "/staff";
  }
  if (hasPermission(profile, "view_kitchen")) {
    return "/kitchen";
  }
  if (hasPermission(profile, "manage_staff")) {
    return "/admin/staff";
  }
  if (hasPermission(profile, "manage_menu")) {
    return "/admin/menu";
  }
  if (hasPermission(profile, "manage_settings")) {
    return "/admin/settings";
  }
  if (hasPermission(profile, "view_reports")) {
    return "/admin/reports";
  }
  return "/account";
}
