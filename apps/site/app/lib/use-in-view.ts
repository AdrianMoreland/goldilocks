import { useEffect, useRef, useState } from "react";

/**
 * True once at least `amount` (0 to 1) of the element has been on screen. It starts true, so the prerendered page and
 * a visitor without script see everything; once mounted, an element that is still below the fold flips to false and
 * back to true (for good) when it scrolls into view. That lets a block hold its animation until it is seen.
 */
export function useInView<T extends Element>(amount = 0.5) {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSeen(true);
          io.disconnect();
        } else setSeen(false);
      },
      { threshold: amount },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [amount]);
  return [ref, seen] as const;
}

/** True when the visitor asked for less motion. Read after mount, so the server render never differs. */
export function usePrefersReducedMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => setReduce(window.matchMedia("(prefers-reduced-motion: reduce)").matches), []);
  return reduce;
}
