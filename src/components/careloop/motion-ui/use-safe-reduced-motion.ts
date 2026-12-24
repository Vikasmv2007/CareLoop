import { useSyncExternalStore } from "react";
import { useReducedMotion } from "framer-motion";

const emptySubscribe = () => () => {};

/**
 * Returns false on SSR and during initial client hydration, then true after mount.
 * Prevents React error #418 when branching on client-only browser preferences.
 */
export function useIsHydrated(): boolean {
  return useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
}

/**
 * Hydration-safe wrapper around framer-motion's useReducedMotion().
 * Always matches SSR output during hydration before applying OS reduced-motion settings.
 */
export function useSafeReducedMotion(): boolean {
  const prefersReducedMotion = useReducedMotion();
  const isHydrated = useIsHydrated();
  return isHydrated && Boolean(prefersReducedMotion);
}
