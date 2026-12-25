import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useSafeReducedMotion } from "./use-safe-reduced-motion";
import { ArrowRight, Search, X } from "lucide-react";

export interface PillNavItem {
  href: string;
  label: string;
}

/**
 * React Bits Pill Nav: smooth sliding underline / highlight across anchor links.
 */
export function PillNav({
  items,
  ariaLabel = "Primary",
  className = "",
}: {
  items: PillNavItem[];
  ariaLabel?: string;
  className?: string;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const [hoveredHref, setHoveredHref] = useState<string | null>(null);
  const [activeHref, setActiveHref] = useState<string>(items[0]?.href ?? "");

  useEffect(() => {
    if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") return;
    const targets = items
      .map((item) => {
        const id = item.href.startsWith("#") ? item.href.slice(1) : "";
        const el = id ? document.getElementById(id) : null;
        return el ? { href: item.href, el } : null;
      })
      .filter((entry): entry is { href: string; el: HTMLElement } => entry !== null);

    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        const topEntry = visible[0];
        if (!topEntry) return;
        const matched = targets.find((t) => t.el === topEntry.target);
        if (matched) setActiveHref(matched.href);
      },
      { rootMargin: "-120px 0px -55% 0px", threshold: 0.05 },
    );

    targets.forEach((t) => observer.observe(t.el));
    return () => observer.disconnect();
  }, [items]);

  const indicatorHref = hoveredHref ?? activeHref;

  return (
    <nav
      aria-label={ariaLabel}
      onMouseLeave={() => setHoveredHref(null)}
      className={`hidden md:flex items-center gap-1 text-sm font-medium text-muted-foreground ${className}`}
    >
      {items.map((item) => {
        const isHighlighted = indicatorHref === item.href;
        return (
          <a
            key={item.href}
            href={item.href}
            onMouseEnter={() => setHoveredHref(item.href)}
            onFocus={() => setHoveredHref(item.href)}
            onBlur={() => setHoveredHref(null)}
            onClick={() => setActiveHref(item.href)}
            className={`relative px-3 py-1.5 rounded-md transition-colors whitespace-nowrap shrink-0 ${
              isHighlighted ? "text-foreground" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <span className="relative z-10">{item.label}</span>
            {isHighlighted && (
              <motion.span
                layoutId="careloop-pill-nav-indicator"
                aria-hidden="true"
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 460, damping: 34 }
                }
                className="absolute inset-x-2 -bottom-0.5 h-0.5 rounded-full bg-primary"
              />
            )}
          </a>
        );
      })}
    </nav>
  );
}

export interface GooeyNavOption<T extends string> {
  code: T;
  label: string;
}

/**
 * React Bits Gooey Nav: organic spring-blended segmented switcher for language selection.
 */
export function GooeyNav<T extends string>({
  id,
  ariaLabel,
  options,
  value,
  onChange,
  layoutGroupId = "careloop-gooey-lang",
}: {
  id?: string;
  ariaLabel: string;
  options: GooeyNavOption<T>[];
  value: T;
  onChange: (next: T) => void;
  layoutGroupId?: string;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const btnRefs = useRef<(HTMLButtonElement | null)[]>([]);

  function handleKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % options.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + options.length) % options.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = options.length - 1;
    else return;
    e.preventDefault();
    const target = options[nextIdx];
    if (target) {
      onChange(target.code);
      btnRefs.current[nextIdx]?.focus();
    }
  }

  return (
    <div
      id={id}
      role="group"
      aria-label={ariaLabel}
      className="relative inline-flex items-center gap-0.5 p-1 rounded-lg bg-muted border border-border/60 shrink-0"
    >
      {options.map((item, idx) => {
        const isActive = value === item.code;
        return (
          <button
            key={item.code}
            ref={(el) => {
              btnRefs.current[idx] = el;
            }}
            type="button"
            aria-pressed={isActive}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            onClick={() => onChange(item.code)}
            className={`relative px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isActive
                ? "text-primary-foreground font-semibold"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {isActive && (
              <motion.span
                layoutId={layoutGroupId}
                aria-hidden="true"
                transition={
                  prefersReducedMotion
                    ? { duration: 0 }
                    : { type: "spring", stiffness: 420, damping: 28, mass: 0.85 }
                }
                className="absolute inset-0 rounded-md bg-primary shadow-xs"
              />
            )}
            <span className="relative z-10">{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export interface SwipeTabItem {
  id: string;
  label: string;
}

/**
 * Kokonut UI Smooth Tab / Swipe Tabs: sliding active tab indicator with directional panel transition.
 */
export function SwipeTabs({
  tabs,
  activeId,
  onChange,
  ariaLabel,
  children,
}: {
  tabs: SwipeTabItem[];
  activeId: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  children: ReactNode;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const prevIndexRef = useRef(0);
  const currentIndex = Math.max(
    0,
    tabs.findIndex((t) => t.id === activeId),
  );
  const direction = currentIndex >= prevIndexRef.current ? 1 : -1;

  useEffect(() => {
    prevIndexRef.current = currentIndex;
  }, [currentIndex]);

  function handleTabKeyDown(e: KeyboardEvent<HTMLButtonElement>, idx: number) {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = tabs.length - 1;
    else return;
    e.preventDefault();
    const target = tabs[nextIdx];
    if (target) {
      onChange(target.id);
      tabRefs.current[nextIdx]?.focus();
    }
  }

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-muted border border-border/60 max-w-full"
      >
        {tabs.map((tab, idx) => {
          const isSelected = tab.id === activeId;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              onClick={() => onChange(tab.id)}
              className={`relative px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isSelected
                  ? "text-foreground font-semibold"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {isSelected && (
                <motion.span
                  layoutId="careloop-swipe-tab-pill"
                  aria-hidden="true"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 450, damping: 32 }
                  }
                  className="absolute inset-0 rounded-lg bg-card border border-border/80 shadow-xs"
                />
              )}
              <span className="relative z-10">{tab.label}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className="overflow-hidden">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeId}
            initial={prefersReducedMotion ? false : { opacity: 0, x: direction * 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReducedMotion ? undefined : { opacity: 0, x: direction * -16 }}
            transition={
              prefersReducedMotion ? { duration: 0 } : { duration: 0.18, ease: [0.16, 1, 0.3, 1] }
            }
          >
            {children}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

export interface CommandActionItem {
  id: string;
  label: string;
  description: string;
  group: string;
  keywords?: string;
  icon: ReactNode;
  onSelect: () => void;
}

/**
 * Kokonut UI Action Search Bar / Command Palette: fast keyboard-accessible workspace & section jump.
 */
export function CommandPalette({
  actions,
  placeholder = "Search workspaces, sections, or pages...",
  triggerLabel = "Search",
}: {
  actions: CommandActionItem[];
  placeholder?: string;
  triggerLabel?: string;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.group.toLowerCase().includes(q) ||
        (a.keywords ?? "").toLowerCase().includes(q),
    );
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    function onGlobalKeyDown(e: globalThis.KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      } else if (e.key === "Escape" && open) {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onGlobalKeyDown);
    return () => window.removeEventListener("keydown", onGlobalKeyDown);
  }, [open]);

  useEffect(() => {
    if (open) {
      const id = window.setTimeout(() => inputRef.current?.focus(), 20);
      return () => window.clearTimeout(id);
    }
    return undefined;
  }, [open]);

  function runAction(action: CommandActionItem) {
    setOpen(false);
    setQuery("");
    action.onSelect();
  }

  function handleInputKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) =>
        filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0,
      );
    } else if (e.key === "Enter" && filtered[activeIndex]) {
      e.preventDefault();
      runAction(filtered[activeIndex]);
    }
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`${triggerLabel} workspaces and sections (Ctrl+K)`}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex items-center gap-2 h-9 px-2.5 sm:px-3 rounded-lg border border-border bg-muted/70 hover:bg-muted text-xs text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Search size={14} aria-hidden="true" className="text-primary shrink-0" />
        <span className="hidden sm:inline">{triggerLabel}</span>
        <kbd className="hidden lg:inline-flex items-center rounded border border-border bg-card px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
          ⌘K
        </kbd>
      </button>

      <AnimatePresence>
        {open && (
          <div
            className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-16 sm:pt-24 bg-overlay backdrop-blur-xs"
            role="dialog"
            aria-modal="true"
            aria-label="Workspace and section command search"
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setOpen(false);
                triggerRef.current?.focus();
              }
            }}
          >
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8, scale: 0.98 }}
              transition={
                prefersReducedMotion ? { duration: 0 } : { duration: 0.16, ease: [0.16, 1, 0.3, 1] }
              }
              className="w-full max-w-lg rounded-xl border border-border bg-card text-card-foreground shadow-xl overflow-hidden"
            >
              <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border">
                <Search size={16} className="text-primary shrink-0" aria-hidden="true" />
                <input
                  ref={inputRef}
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder={placeholder}
                  aria-label={placeholder}
                  className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none min-w-0"
                />
                <button
                  type="button"
                  aria-label="Close search"
                  onClick={() => {
                    setOpen(false);
                    triggerRef.current?.focus();
                  }}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>

              <div
                role="listbox"
                aria-label="Matching actions"
                className="max-h-80 overflow-y-auto p-2 space-y-1"
              >
                {filtered.length === 0 ? (
                  <p className="py-8 text-center text-xs text-muted-foreground">
                    No matching workspaces or sections.
                  </p>
                ) : (
                  filtered.map((item, idx) => {
                    const isFocused = idx === activeIndex;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isFocused}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => runAction(item)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-left transition-colors cursor-pointer ${
                          isFocused
                            ? "bg-secondary text-foreground"
                            : "text-foreground hover:bg-muted/70"
                        }`}
                      >
                        <span className="w-8 h-8 rounded-md bg-background border border-border text-primary grid place-items-center shrink-0">
                          {item.icon}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className="block text-sm font-semibold truncate">{item.label}</span>
                          <span className="block text-xs text-muted-foreground truncate">
                            {item.description}
                          </span>
                        </span>
                        <span className="text-[11px] text-muted-foreground shrink-0">
                          {item.group}
                        </span>
                        <ArrowRight
                          size={14}
                          aria-hidden="true"
                          className={`shrink-0 transition-transform ${
                            isFocused ? "text-primary translate-x-0.5" : "text-muted-foreground"
                          }`}
                        />
                      </button>
                    );
                  })
                )}
              </div>

              <div className="px-4 py-2 border-t border-border bg-muted/40 flex items-center justify-between text-[11px] text-muted-foreground">
                <span>Use ↑ ↓ to navigate · Enter to open</span>
                <span>Esc to close</span>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
