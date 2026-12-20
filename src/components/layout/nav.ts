import {
  BarChart3, Bell, Calculator, FileSpreadsheet, PiggyBank, HandCoins, LayoutDashboard, Map, Settings, ShieldCheck, Users, Wallet, Landmark,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/lib/domain/types";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  roles: Role[];
  group: "main" | "manage" | "system";
}

const ALL: Role[] = ["owner", "admin", "collector"];
const MGMT: Role[] = ["owner", "admin"];

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Inicio", icon: LayoutDashboard, roles: MGMT, group: "main" },
  { href: "/collect", label: "Cobro del día", icon: HandCoins, roles: ALL, group: "main" },
  { href: "/clients", label: "Clientes", icon: Users, roles: ALL, group: "main" },
  { href: "/loans", label: "Préstamos", icon: Landmark, roles: MGMT, group: "main" },
  { href: "/cash", label: "Caja", icon: Wallet, roles: ALL, group: "manage" },
  { href: "/routes", label: "Rutas y cobradores", icon: Map, roles: MGMT, group: "manage" },
  { href: "/capital", label: "Capital y ganancias", icon: PiggyBank, roles: MGMT, group: "manage" },
  { href: "/reports", label: "Reportes", icon: BarChart3, roles: MGMT, group: "manage" },
  { href: "/simulator", label: "Simulador", icon: Calculator, roles: ALL, group: "manage" },
  { href: "/notifications", label: "Notificaciones", icon: Bell, roles: ALL, group: "system" },
  { href: "/import", label: "Pasar libretas", icon: FileSpreadsheet, roles: MGMT, group: "system" },
  { href: "/audit", label: "Auditoría", icon: ShieldCheck, roles: MGMT, group: "system" },
  { href: "/settings", label: "Configuración", icon: Settings, roles: ALL, group: "system" },
];

export function navFor(role: Role) {
  return NAV_ITEMS.filter((i) => i.roles.includes(role));
}

export function homeFor(role: Role) {
  return role === "collector" ? "/collect" : "/dashboard";
}
