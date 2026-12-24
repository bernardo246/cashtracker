import { ArrowLeftRight, LayoutDashboard, Settings2, TrendingDown, TrendingUp, type LucideIcon } from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: "Visão geral", href: "/visao-geral", icon: LayoutDashboard },
  { label: "Lançamentos", href: "/lancamentos", icon: ArrowLeftRight },
  { label: "Gastos", href: "/gastos", icon: TrendingDown },
  { label: "Entradas", href: "/entradas", icon: TrendingUp },
  { label: "Ajustes", href: "/ajustes", icon: Settings2 },
];

/** No celular, Entradas é uma aba dentro de Gastos: sobra espaço para o + no centro. */
export const TAB_ITEMS = NAV_ITEMS.filter((i) => i.href !== "/entradas");

export function isActive(pathname: string | null, href: string): boolean {
  return pathname === href || (pathname?.startsWith(`${href}/`) ?? false);
}

export function isTabActive(pathname: string | null, href: string): boolean {
  return isActive(pathname, href) || (href === "/gastos" && isActive(pathname, "/entradas"));
}
