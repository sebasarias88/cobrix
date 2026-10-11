import type { Role, User } from "./types";

export type Permission =
  | "dashboard.view"
  | "reports.view"
  | "reports.export"
  | "clients.viewAll"
  | "clients.create"
  | "clients.edit"
  | "loans.create"
  | "loans.cancel"
  | "payments.create"
  | "payments.void"
  | "cash.manageBase"
  | "cash.close"
  | "routes.manage"
  | "users.manage"
  | "settings.manage"
  | "audit.view";

const MATRIX: Record<Role, Permission[]> = {
  owner: [
    "dashboard.view", "reports.view", "reports.export", "clients.viewAll", "clients.create", "clients.edit",
    "loans.create", "loans.cancel", "payments.create", "payments.void", "cash.manageBase", "cash.close",
    "routes.manage", "users.manage", "settings.manage", "audit.view",
  ],
  admin: [
    "dashboard.view", "reports.view", "reports.export", "clients.viewAll", "clients.create", "clients.edit",
    "loans.create", "payments.create", "payments.void", "cash.manageBase", "cash.close", "routes.manage", "audit.view",
  ],
  collector: ["clients.create", "loans.create", "payments.create", "cash.close"],
};

export function can(user: User | null | undefined, permission: Permission): boolean {
  if (!user) return false;
  return MATRIX[user.role].includes(permission);
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Dueño",
  admin: "Administrador",
  collector: "Cobrador",
};
