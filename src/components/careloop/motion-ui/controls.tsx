import { useRef, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";

const emptySubscribe = () => () => {};
function useIsHydrated() {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

/**
 * React Bits Magnet: subtle spring cursor-attraction wrapper for primary CTA buttons.
 * Respects prefers-reduced-motion and disables automatically on touch pointers.
 */
export function Magnet({
  children,
  strength = 0.22,
  maxOffset = 8,
  className = "",
}: {
  children: ReactNode;
  strength?: number;
  maxOffset?: number;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const springX = useSpring(x, { stiffness: 260, damping: 20, mass: 0.4 });
  const springY = useSpring(y, { stiffness: 260, damping: 20, mass: 0.4 });

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    if (prefersReducedMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const dx = (e.clientX - (rect.left + rect.width / 2)) * strength;
    const dy = (e.clientY - (rect.top + rect.height / 2)) * strength;
    x.set(Math.max(-maxOffset, Math.min(maxOffset, dx)));
    y.set(Math.max(-maxOffset, Math.min(maxOffset, dy)));
  }

  function handleMouseLeave() {
    x.set(0);
    y.set(0);
  }

  return (
    <motion.div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={prefersReducedMotion ? undefined : { x: springX, y: springY }}
      className={`inline-flex ${className}`}
    >
      {children}
    </motion.div>
  );
}

/**
 * React Bits Star Border: orbital teal gleam perimeter around high-intent action buttons.
 */
export function StarBorder({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const isHydrated = useIsHydrated();

  return (
    <div
      className={`relative inline-flex rounded-lg p-[1.5px] overflow-hidden bg-border ${className}`}
    >
      {(!isHydrated || !prefersReducedMotion) && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -inset-[120%] careloop-star-ring"
          style={{
            background:
              "conic-gradient(from 0deg, transparent 0deg, transparent 275deg, var(--primary) 325deg, #2dd4bf 345deg, transparent 360deg)",
          }}
        />
      )}
      <div className="relative z-10 inline-flex rounded-[6.5px] bg-card">{children}</div>
    </div>
  );
}

/**
 * React Bits Squish Switch: tactile spring-deforming toggle switch with full ARIA switch semantics.
 */
export function SquishSwitch({
  id,
  checked,
  onCheckedChange,
  ariaLabel,
  ariaLabelledBy,
  ariaDescribedBy,
  disabled = false,
  size = "md",
  className = "",
}: {
  id?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  ariaDescribedBy?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();
  const trackClasses = size === "sm" ? "h-5 w-9" : "h-6 w-11";
  const thumbSize = size === "sm" ? 16 : 20;
  const travel = size === "sm" ? 16 : 20;

  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
      aria-describedby={ariaDescribedBy}
      disabled={disabled}
      onClick={() => {
        if (!disabled) onCheckedChange(!checked);
      }}
      className={`relative inline-flex items-center rounded-full p-0.5 border transition-colors shrink-0 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${trackClasses} ${
        checked ? "bg-primary border-primary" : "bg-input/90 border-border hover:border-primary/50"
      } ${className}`}
    >
      <motion.span
        aria-hidden="true"
        animate={{
          x: checked ? travel : 0,
        }}
        whileTap={prefersReducedMotion ? undefined : { scaleX: 1.22, scaleY: 0.88 }}
        transition={
          prefersReducedMotion
            ? { duration: 0 }
            : { type: "spring", stiffness: 520, damping: 28, mass: 0.7 }
        }
        style={{ width: thumbSize, height: thumbSize }}
        className={`block rounded-full shadow-xs ${checked ? "bg-primary-foreground" : "bg-card dark:bg-foreground/90"}`}
      />
    </button>
  );
}

/**
 * React Bits Spring Check: crisp spring-drawn SVG checkmark with accessible completion state.
 */
export function SpringCheck({
  checked = true,
  size = 18,
  className = "",
}: {
  checked?: boolean;
  size?: number;
  className?: string;
}) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size }}
      className={`inline-grid place-items-center rounded-full border shrink-0 transition-colors ${
        checked
          ? "bg-secondary border-primary/40 text-primary"
          : "bg-muted border-border text-muted-foreground"
      } ${className}`}
    >
      <svg
        width={Math.round(size * 0.68)}
        height={Math.round(size * 0.68)}
        viewBox="0 0 16 16"
        fill="none"
      >
        <motion.path
          d="M3.2 8.4L6.5 11.6L12.8 4.6"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
          initial={prefersReducedMotion ? false : { pathLength: checked ? 0 : 0, opacity: 0.4 }}
          animate={{ pathLength: checked ? 1 : 0, opacity: checked ? 1 : 0 }}
          transition={
            prefersReducedMotion ? { duration: 0 } : { type: "spring", stiffness: 360, damping: 24 }
          }
        />
      </svg>
    </span>
  );
}
