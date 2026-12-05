import type { Permission } from "./rbac";

export type NavItem = {
  href: string;
  label: string;
  icon: string;
  phase?: 2;
  permission?: Permission;
};
export type NavGroup = { label: string; items: NavItem[] };

export const NAV: NavGroup[] = [
  { label: "Tổng quan", items: [{ href: "/", label: "Dashboard", icon: "LayoutDashboard" }] },
  {
    label: "Chiến lược",
    items: [
      { href: "/brand", label: "Brand Knowledge", icon: "BookMarked" },
      { href: "/strategy", label: "Content Strategy", icon: "Layers" },
      { href: "/modules/market-research", label: "Market Research", icon: "Globe2", phase: 2 },
      { href: "/modules/competitors", label: "Competitor Analysis", icon: "Swords", phase: 2 },
      { href: "/modules/customer-insight", label: "Customer Insight", icon: "Users", phase: 2 },
    ],
  },
  {
    label: "Sản xuất",
    items: [
      { href: "/ideas", label: "Idea Library", icon: "Lightbulb" },
      { href: "/calendar", label: "Content Calendar", icon: "CalendarDays" },
      { href: "/studio", label: "Content Studio", icon: "PenSquare" },
      { href: "/production", label: "Production", icon: "KanbanSquare" },
      { href: "/approvals", label: "Approval Center", icon: "BadgeCheck" },
    ],
  },
  {
    label: "Phân phối & đo lường",
    items: [
      { href: "/modules/media-library", label: "Media Library", icon: "Images", phase: 2 },
      { href: "/modules/publishing", label: "Social Publishing", icon: "Send", phase: 2 },
      { href: "/modules/analytics", label: "Social Analytics", icon: "BarChart3", phase: 2 },
      { href: "/modules/campaigns", label: "Campaigns", icon: "Flag", phase: 2 },
      { href: "/modules/leads", label: "Leads", icon: "Contact", phase: 2 },
    ],
  },
  {
    label: "Hệ thống",
    items: [
      { href: "/modules/ai-assistant", label: "AI Assistant", icon: "Sparkles", phase: 2 },
      { href: "/settings", label: "Settings", icon: "Settings" },
    ],
  },
];

export function labelForPath(pathname: string): { label: string; group?: string } | null {
  for (const g of NAV) {
    for (const item of g.items) {
      if (item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(item.href + "/")) {
        return { label: item.label, group: g.label };
      }
    }
  }
  return null;
}
