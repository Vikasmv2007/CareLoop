import { useRef, useState, type MouseEvent, type ReactNode } from "react";
import { motion, useMotionValue, useSpring } from "framer-motion";
import { Check, Printer, RefreshCw } from "lucide-react";
import { useSafeReducedMotion } from "./use-safe-reduced-motion";

export interface StepperItem {
  id: string;
  title: string;
  desc: string;
  icon: ReactNode;
}

/**
 * React Bits Stepper: connected progress line + interactive step cards keeping all steps accessible.
 */
export function Stepper({
  steps,
  title,
  subtitle,
  titleId,
}: {
  steps: StepperItem[];
  title: string;
  subtitle: string;
  titleId: string;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const progressRatio = steps.length > 1 ? activeIndex / (steps.length - 1) : 1;

  return (
    <section
      id="how-it-works"
      aria-labelledby={titleId}
      className="scroll-mt-32 lg:col-span-7 rounded-xl border border-border bg-card p-5 sm:p-6 space-y-5 flex flex-col justify-center min-w-0"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id={titleId} className="text-base font-bold text-foreground">
          {title}
        </h2>
        <p className="text-xs text-muted-foreground">{subtitle}</p>
      </div>

      {/* Connected desktop step progress track */}
      <div className="hidden sm:block relative px-5 pt-1" aria-hidden="true">
        <div className="h-0.5 w-full rounded-full bg-border overflow-hidden">
          <motion.div
            initial={false}
            animate={{ scaleX: Math.max(0.18, progressRatio) }}
            transition={
              prefersReducedMotion
                ? { duration: 0 }
                : { type: "spring", stiffness: 320, damping: 30 }
            }
            style={{ transformOrigin: "left center" }}
            className="h-full w-full bg-primary"
          />
        </div>
        <div className="absolute inset-x-4 top-0 flex items-center justify-between -translate-y-1.5">
          {steps.map((step, idx) => {
            const reached = idx <= activeIndex;
            return (
              <span
                key={step.id}
                className={`w-4 h-4 rounded-full border-2 grid place-items-center transition-colors ${
                  reached
                    ? "bg-primary border-primary text-primary-foreground"
                    : "bg-card border-border text-muted-foreground"
                }`}
              >
                {idx < activeIndex && <Check size={9} strokeWidth={3} />}
              </span>
            );
          })}
        </div>
      </div>

      <ol className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
        {steps.map((step, index) => {
          const isActive = index === activeIndex;
          return (
            <li key={step.id} className="min-w-0">
              <button
                type="button"
                aria-current={isActive ? "step" : undefined}
                onClick={() => setActiveIndex(index)}
                onMouseEnter={() => setActiveIndex(index)}
                className={`w-full h-full text-left flex flex-col gap-2 rounded-lg border p-3.5 transition-all duration-150 cursor-pointer ${
                  isActive
                    ? "border-primary/55 bg-secondary/45 -translate-y-0.5"
                    : "border-border bg-background hover:border-[var(--line-strong)] hover:-translate-y-0.5"
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span
                    className={`w-8 h-8 rounded-md grid place-items-center shrink-0 transition-colors ${
                      isActive ? "bg-primary text-primary-foreground" : "bg-secondary text-primary"
                    }`}
                  >
                    {step.icon}
                  </span>
                  <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                    {index + 1}/{steps.length}
                  </span>
                </span>
                <span className="block text-sm font-bold text-foreground">{step.title}</span>
                <span className="block text-xs leading-relaxed text-muted-foreground">
                  {step.desc}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/**
 * React Bits Spotlight Card: cursor-following radial teal spotlight border & subtle sheen.
 */
export function SpotlightCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const [coords, setCoords] = useState({ x: 50, y: 50, active: false });

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setCoords({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      active: true,
    });
  }

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={() => setCoords((prev) => ({ ...prev, active: false }))}
      className={`relative rounded-lg overflow-hidden border border-border bg-card transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-card-hover)] ${className}`}
    >
      {!prefersReducedMotion && coords.active && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            background: `radial-gradient(240px circle at ${coords.x}px ${coords.y}px, var(--spotlight-color), transparent 72%)`,
          }}
        />
      )}
      <div className="relative z-10">{children}</div>
    </div>
  );
}

/**
 * React Bits Tilted Card: gentle 3D perspective tilt + hover zoom + WCAG-safe scrim caption.
 */
export function TiltedCard({
  children,
  className = "",
  maxTilt = 4,
}: {
  children: ReactNode;
  className?: string;
  maxTilt?: number;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const rotateX = useMotionValue(0);
  const rotateY = useMotionValue(0);
  const springX = useSpring(rotateX, { stiffness: 220, damping: 24 });
  const springY = useSpring(rotateY, { stiffness: 220, damping: 24 });

  function handleMouseMove(e: MouseEvent<HTMLDivElement>) {
    if (prefersReducedMotion || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    rotateX.set(-py * maxTilt * 2);
    rotateY.set(px * maxTilt * 2);
  }

  function handleMouseLeave() {
    rotateX.set(0);
    rotateY.set(0);
  }

  return (
    <div style={{ perspective: 900 }} className={className}>
      <motion.div
        ref={ref}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        style={
          prefersReducedMotion
            ? undefined
            : { rotateX: springX, rotateY: springY, transformStyle: "preserve-3d" }
        }
        className="w-full h-full group"
      >
        {children}
      </motion.div>
    </div>
  );
}

/**
 * React Bits Magic Bento Grid & Card: pointer-reactive subtle teal border glow across bento tiles.
 */
export function MagicBento({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 gap-4 sm:gap-5 ${className}`}>
      {children}
    </div>
  );
}

export function MagicBentoCard({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const prefersReducedMotion = useSafeReducedMotion();
  const [pos, setPos] = useState({ x: 0, y: 0, hovering: false });

  function onMove(e: MouseEvent<HTMLDivElement>) {
    if (prefersReducedMotion) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setPos({ x: e.clientX - rect.left, y: e.clientY - rect.top, hovering: true });
  }

  return (
    <div
      onMouseMove={onMove}
      onMouseLeave={() => setPos((p) => ({ ...p, hovering: false }))}
      className={`relative rounded-xl border border-border bg-card p-5 sm:p-6 overflow-hidden transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--line-strong)] hover:shadow-[var(--shadow-card-hover)] min-w-0 ${className}`}
    >
      {!prefersReducedMotion && pos.hovering && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            background: `radial-gradient(320px circle at ${pos.x}px ${pos.y}px, var(--spotlight-color), transparent 70%)`,
          }}
        />
      )}
      <div className="relative z-10 h-full flex flex-col">{children}</div>
    </div>
  );
}

/**
 * Kokonut UI Receipt Printer: compact animated pharmacy refill handoff summary slip.
 */
export function ReceiptPrinter({ className = "" }: { className?: string }) {
  const reduceMotion = useSafeReducedMotion();
  const [printKey, setPrintKey] = useState(0);

  return (
    <div
      className={`rounded-lg border-t border-border bg-muted/40 pt-3 px-3 pb-3 space-y-2 ${className}`}
      aria-label="Pharmacy refill handoff summary slip"
    >
      <div className="flex items-center justify-between gap-2 border-b border-dashed border-border pb-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-foreground">
          <Printer size={13} className="text-primary shrink-0" aria-hidden="true" />
          Pharmacy Handoff Slip
        </span>
        <button
          type="button"
          onClick={() => setPrintKey((k) => k + 1)}
          aria-label="Replay refill slip preview"
          className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline cursor-pointer"
        >
          <RefreshCw size={11} aria-hidden="true" />
          Preview slip
        </button>
      </div>

      <div className="overflow-hidden">
        <motion.div
          key={printKey}
          initial={reduceMotion ? false : { y: -18, opacity: 0.2 }}
          animate={{ y: 0, opacity: 1 }}
          transition={reduceMotion ? { duration: 0 } : { duration: 0.38, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-1.5 text-[11px] font-mono tabular-nums text-muted-foreground"
        >
          <div className="flex items-center justify-between gap-2">
            <span>Eligibility</span>
            <span className="font-medium text-foreground">Active doctor Rx</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Stock check</span>
            <span className="font-medium text-success">Verified in pharmacy</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span>Handoff states</span>
            <span className="font-medium text-foreground">Ready · Picked up · Delivery</span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
