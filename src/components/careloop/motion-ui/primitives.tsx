import { type ReactNode } from "react";
import { motion } from "framer-motion";
import { Moon, Search, Sun, X } from "lucide-react";
import { useTheme } from "@/lib/careloop/theme";
import { useSafeReducedMotion } from "./use-safe-reduced-motion";

function isJsdomEnvironment() {
  return typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent);
}

/**
 * Scroll-triggered reveal using GPU-composited transform and opacity only.
 * Uses amount: "some" so tall sections on mobile always reveal reliably.
 */
export function ScrollReveal({
  children,
  delay = 0,
  y = 14,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  y?: number;
  className?: string;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  if (prefersReducedMotion || isJsdomEnvironment()) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial={{ opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.42, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerGrid({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  if (prefersReducedMotion || isJsdomEnvironment()) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      initial="hidden"
      whileInView="show"
      viewport={{ once: true, amount: "some" }}
      variants={{
        hidden: {},
        show: {
          transition: {
            staggerChildren: 0.045,
          },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  if (prefersReducedMotion || isJsdomEnvironment()) {
    return <div className={className}>{children}</div>;
  }
  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 12 },
        show: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.34, ease: [0.22, 1, 0.36, 1] },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface FilterTabOption<T extends string> {
  id: T;
  label: string;
  count?: number;
}

/**
 * Reference-Board style horizontal filter bar: hairline category tabs with
 * inline tabular counts, sliding active indicator, and optional paired search input.
 */
export function FilterBar<T extends string>({
  tabs,
  activeId,
  onChange,
  ariaLabel,
  searchValue,
  onSearchChange,
  searchPlaceholder = "Search...",
  searchAriaLabel = "Search items",
  layoutId = "careloop-filter-bar-active",
  itemRole = "tab",
  className = "",
}: {
  tabs: FilterTabOption<T>[];
  activeId: T;
  onChange: (id: T) => void;
  ariaLabel: string;
  searchValue?: string;
  onSearchChange?: (next: string) => void;
  searchPlaceholder?: string;
  searchAriaLabel?: string;
  layoutId?: string;
  itemRole?: "tab" | "button";
  className?: string;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const hasSearch = typeof onSearchChange === "function";

  return (
    <div className={`flex flex-wrap items-center justify-between gap-3 py-1 min-w-0 ${className}`}>
      <div
        role={itemRole === "tab" ? "tablist" : "group"}
        aria-label={ariaLabel}
        className="flex flex-wrap items-center gap-1.5 min-w-0"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeId;
          const ariaState =
            itemRole === "tab" ? { "aria-selected": isActive } : { "aria-pressed": isActive };
          return (
            <button
              key={tab.id}
              type="button"
              role={itemRole}
              {...ariaState}
              onClick={() => onChange(tab.id)}
              className={`relative inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                isActive
                  ? "text-foreground font-semibold border-[var(--line-strong)]"
                  : "text-muted-foreground font-medium border-transparent hover:text-foreground hover:bg-accent/60"
              }`}
            >
              {isActive && (
                <motion.span
                  layoutId={layoutId}
                  aria-hidden="true"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 460, damping: 34 }
                  }
                  className="absolute inset-0 rounded-lg bg-card border border-[var(--line-strong)] -z-10"
                />
              )}
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  aria-hidden="true"
                  className={`tabular-nums text-[11px] ${
                    isActive ? "text-primary font-semibold" : "text-muted-foreground/80"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {hasSearch && (
        <div className="relative flex items-center w-full sm:w-64 shrink-0">
          <Search
            size={14}
            aria-hidden="true"
            className="pointer-events-none absolute left-3 text-muted-foreground"
          />
          <input
            type="search"
            value={searchValue ?? ""}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchAriaLabel}
            className="w-full h-8 pl-8 pr-8 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground hover:border-[var(--line-strong)] focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20 transition-colors"
          />
          {searchValue && (
            <button
              type="button"
              onClick={() => onSearchChange("")}
              aria-label="Clear search"
              className="absolute right-2 p-0.5 rounded text-muted-foreground hover:text-foreground cursor-pointer"
            >
              <X size={13} aria-hidden="true" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Crisp Sun/Moon theme toggle button wired to CareLoop ThemeProvider.
 */
export function ThemeToggleButton({
  className = "",
  showLabel = false,
}: {
  className?: string;
  showLabel?: boolean;
}) {
  const { resolvedTheme, setTheme } = useTheme();
  const isDark = resolvedTheme === "dark";
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";

  return (
    <button
      type="button"
      onClick={() => setTheme(isDark ? "light" : "dark")}
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center gap-1.5 h-8 ${
        showLabel ? "px-2.5" : "w-8"
      } rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground hover:border-[var(--line-strong)] hover:bg-accent/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${className}`}
    >
      {isDark ? <Sun size={14} aria-hidden="true" /> : <Moon size={14} aria-hidden="true" />}
      {showLabel && <span className="text-xs font-medium">{isDark ? "Light" : "Dark"}</span>}
    </button>
  );
}
