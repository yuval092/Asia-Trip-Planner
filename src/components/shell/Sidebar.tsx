"use client";

import { useUIStore } from "@/stores/uiStore";
import { useTheme } from "next-themes";
import { cn } from "@/lib/utils";
import {
  Map as MapIcon,
  CalendarDays,
  BarChart3,
  Settings,
  MapPin,
  CloudRain,
  Route,
  Star,
  DollarSign,
  FileCheck,
  Target,
  Users,
  Zap,
  BookOpen,
  Scale,
  PanelLeftClose,
  PanelLeftOpen,
  Sun,
  Moon,
  X,
  Menu,
  Sparkles,
  HeartPulse,
} from "lucide-react";
import type { AppView } from "@/types";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import { useEffect, useState } from "react";

interface NavItem {
  view: AppView;
  label: string;
  emoji: string;
  icon: React.ComponentType<{ className?: string }>;
}

const DISCOVER_ITEMS: NavItem[] = [
  { view: "map", label: "Map", emoji: "📍", icon: MapIcon },
  { view: "regions-browser", label: "Regions", emoji: "🗺️", icon: MapPin },
];

const PLAN_ITEMS: NavItem[] = [
  { view: "itinerary", label: "Itinerary", emoji: "📅", icon: CalendarDays },
  { view: "analysis", label: "Analysis", emoji: "📈", icon: BarChart3 },
];

const DATA_ITEMS: NavItem[] = [
  { view: "data-regions", label: "Regions", emoji: "🗂️", icon: MapPin },
  { view: "data-weather", label: "Weather", emoji: "🌦️", icon: CloudRain },
  { view: "data-transport", label: "Transport", emoji: "💸", icon: Route },
  { view: "data-festivals", label: "Festivals", emoji: "🎉", icon: Star },
  { view: "data-costs", label: "Costs", emoji: "💰", icon: DollarSign },
  { view: "data-visas", label: "Visas", emoji: "🛂", icon: FileCheck },
  { view: "data-activities", label: "Activities", emoji: "🎯", icon: Target },
  { view: "data-social", label: "Social Scene", emoji: "👥", icon: Users },
  { view: "data-health", label: "Health", emoji: "🏥", icon: HeartPulse },
];

const TOOLS_ITEMS: NavItem[] = [
  { view: "ai-assistant", label: "AI Assistant", emoji: "🤖", icon: Sparkles },
  { view: "optimize", label: "Optimize", emoji: "⚡", icon: Zap },
  { view: "examples", label: "Examples", emoji: "📚", icon: BookOpen },
  { view: "compare", label: "Compare", emoji: "⚖️", icon: Scale },
];

const ADMIN_ITEMS: NavItem[] = [
  { view: "settings", label: "Settings", emoji: "⚙️", icon: Settings },
  { view: "docs", label: "Docs", emoji: "📖", icon: BookOpen },
];

function SidebarSection({
  title,
  items,
  active,
  onSelect,
  collapsed,
}: {
  title: string;
  items: NavItem[];
  active: AppView;
  onSelect: (v: AppView) => void;
  collapsed: boolean;
}) {
  return (
    <div className="px-2 py-2">
      {!collapsed && (
        <div className="px-2 py-1.5 text-[10px] font-bold uppercase tracking-[0.12em] text-text-muted">
          {title}
        </div>
      )}
      {/* When collapsed, DON'T render an internal divider here — the
          between-section dividers in <Sidebar> already provide visual
          separation. Having both created doubled-up lines that looked
          cluttered ("funny") in the narrow 64px rail. */}
      <div className="space-y-0.5">
        {items.map((item) => {
          const isActive = active === item.view;
          return (
            <button
              key={item.view}
              onClick={() => onSelect(item.view)}
              title={collapsed ? item.label : undefined}
              className={cn(
                "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-all group relative",
                collapsed && "justify-center",
                isActive
                  ? "bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold"
                  : "text-text-secondary hover:bg-surface-2 hover:text-text-primary",
              )}
            >
              {isActive && (
                <motion.span
                  layoutId="sidebar-active"
                  className="absolute left-0 top-1/2 -translate-y-1/2 h-5 w-1 rounded-r-full brand-gradient"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span className="text-base leading-none shrink-0">{item.emoji}</span>
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SidebarHeader({ collapsed }: { collapsed: boolean }) {
  return (
    <div className="px-3 py-3 flex items-center gap-2.5 border-b border-surface-3">
      {/* New logo: location pin with mountain + sun (replaces the old compass icon).
          See public/logo-icon.svg. Rendered as an <img> so the SVG's gradients
          and snow-cap detail are preserved at every scale. */}
      <img
        src="/logo-icon.svg"
        alt=""
        aria-hidden="true"
        width={36}
        height={36}
        className="w-9 h-9 shrink-0 drop-shadow-sm"
      />
      {!collapsed && (
        <div className="min-w-0">
          <div className="text-sm font-bold font-heading text-text-primary leading-tight tracking-tight truncate">
            Asia Backpacker
          </div>
          <div className="text-[10px] text-text-tertiary leading-tight font-medium">
            Trip Planner
          </div>
        </div>
      )}
    </div>
  );
}

function SidebarFooter({ collapsed }: { collapsed: boolean }) {
  const { theme, setTheme } = useTheme();
  const toggleSidebar = useUIStore((s) => s.toggleSidebar);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return (
    <div className="px-2 py-2 border-t border-surface-3 space-y-0.5">
      {mounted && (
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          title="Toggle theme"
          aria-label="Toggle theme"
          className={cn(
            "w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors text-text-secondary hover:bg-surface-2 hover:text-text-primary",
            collapsed && "justify-center",
          )}
        >
          {theme === "dark" ? <Sun className="w-4 h-4 shrink-0" /> : <Moon className="w-4 h-4 shrink-0" />}
          {!collapsed && <span>{theme === "dark" ? "Light mode" : "Dark mode"}</span>}
        </button>
      )}
      <button
        onClick={toggleSidebar}
        title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        className={cn(
          "w-full hidden lg:flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-sm transition-colors text-text-secondary hover:bg-surface-2 hover:text-text-primary",
          collapsed && "justify-center",
        )}
      >
        {collapsed ? <PanelLeftOpen className="w-4 h-4 shrink-0" /> : <PanelLeftClose className="w-4 h-4 shrink-0" />}
        {!collapsed && <span>Collapse</span>}
      </button>
    </div>
  );
}

export function Sidebar() {
  const activeView = useUIStore((s) => s.activeView);
  const setView = useUIStore((s) => s.setView);
  const collapsed = useUIStore((s) => s.sidebarCollapsed);
  const mobileNavOpen = useUIStore((s) => s.mobileNavOpen);
  const setMobileNavOpen = useUIStore((s) => s.setMobileNavOpen);

  // DES-7: Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (mobileNavOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => { document.body.style.overflow = ""; };
  }, [mobileNavOpen]);

  return (
    <>
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden lg:flex shrink-0 bg-surface-0 border-r border-surface-3 flex-col transition-all duration-200",
          collapsed ? "w-16" : "w-60",
        )}
      >
        <SidebarHeader collapsed={collapsed} />
        <nav className="flex-1 overflow-y-auto py-1">
          <SidebarSection title="Discover" items={DISCOVER_ITEMS} active={activeView} onSelect={setView} collapsed={collapsed} />
          <div className="h-px bg-surface-3 mx-3" />
          <SidebarSection title="Plan" items={PLAN_ITEMS} active={activeView} onSelect={setView} collapsed={collapsed} />
          <div className="h-px bg-surface-3 mx-3" />
          <SidebarSection title="Data Sources" items={DATA_ITEMS} active={activeView} onSelect={setView} collapsed={collapsed} />
          <div className="h-px bg-surface-3 mx-3" />
          <SidebarSection title="Tools" items={TOOLS_ITEMS} active={activeView} onSelect={setView} collapsed={collapsed} />
          <div className="h-px bg-surface-3 mx-3" />
          <SidebarSection title="Admin" items={ADMIN_ITEMS} active={activeView} onSelect={setView} collapsed={collapsed} />
        </nav>
        <SidebarFooter collapsed={collapsed} />
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileNavOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileNavOpen(false)}
              className="lg:hidden fixed inset-0 z-50 bg-black/50 backdrop-blur-sm"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 300, damping: 30 }}
              className="lg:hidden fixed left-0 top-0 bottom-0 z-50 w-72 bg-surface-0 border-r border-surface-3 flex flex-col"
            >
              <div className="flex items-center justify-between">
                <SidebarHeader collapsed={false} />
                <Button variant="ghost" size="icon" className="mr-2 shrink-0" onClick={() => setMobileNavOpen(false)}>
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <nav className="flex-1 overflow-y-auto py-1">
                <SidebarSection title="Discover" items={DISCOVER_ITEMS} active={activeView} onSelect={setView} collapsed={false} />
                <div className="h-px bg-surface-3 mx-3" />
                <SidebarSection title="Plan" items={PLAN_ITEMS} active={activeView} onSelect={setView} collapsed={false} />
                <div className="h-px bg-surface-3 mx-3" />
                <SidebarSection title="Data Sources" items={DATA_ITEMS} active={activeView} onSelect={setView} collapsed={false} />
                <div className="h-px bg-surface-3 mx-3" />
                <SidebarSection title="Tools" items={TOOLS_ITEMS} active={activeView} onSelect={setView} collapsed={false} />
                <div className="h-px bg-surface-3 mx-3" />
                <SidebarSection title="Admin" items={ADMIN_ITEMS} active={activeView} onSelect={setView} collapsed={false} />
              </nav>
              <SidebarFooter collapsed={false} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}

export function MobileMenuButton() {
  const setMobileNavOpen = useUIStore((s) => s.setMobileNavOpen);
  return (
    <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobileNavOpen(true)}>
      <Menu className="w-4 h-4" />
    </Button>
  );
}
