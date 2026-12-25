export const appRoles = ["admin", "staff", "kitchen"] as const;

export type AppRole = (typeof appRoles)[number];

export const roleLabels: Record<AppRole, string> = {
  admin: "Admin",
  staff: "Reception",
  kitchen: "Kitchen",
};

export const roleFullLabels: Record<AppRole, string> = {
  admin: "Administrator",
  staff: "Reception",
  kitchen: "Kitchen staff",
};

export const appPermissions = [
  "view_overview",
  "manage_staff",
  "manage_tables",
  "view_kitchen",
  "manage_menu",
  "menu_view",
  "menu_create",
  "menu_edit",
  "menu_availability",
  "menu_delete",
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
    label: "Menu management (full legacy)",
    description: "Legacy full access to menu categories, dishes, and photos.",
  },
  menu_view: {
    label: "Menu: View management",
    description: "Open the Menu Management page and view hidden or sold-out dishes.",
  },
  menu_create: {
    label: "Menu: Add dishes & categories",
    description: "Create new menu categories, dishes, and upload dish photos.",
  },
  menu_edit: {
    label: "Menu: Edit dishes & categories",
    description: "Edit dish details, prices, photos, and toggle category visibility.",
  },
  menu_availability: {
    label: "Menu: Toggle sold out / active",
    description: "Mark dishes as available, sold out, hidden, or active.",
  },
  menu_delete: {
    label: "Menu: Delete dishes & categories",
    description: "Permanently delete unused menu items and categories.",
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

export const menuAccessPermissions: readonly AppPermission[] = [
  "manage_menu",
  "menu_view",
  "menu_create",
  "menu_edit",
  "menu_availability",
  "menu_delete",
];

export function hasAnyPermission(
  profile: Pick<UserProfile, "role" | "is_active" | "permissions">,
  permissions: readonly AppPermission[],
): boolean {
  return permissions.some((permission) => hasPermission(profile, permission));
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
  if (hasAnyPermission(profile, menuAccessPermissions)) {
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
