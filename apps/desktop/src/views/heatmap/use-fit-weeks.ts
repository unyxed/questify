import { domain } from "@questify/core";
import { useEffect, useState, type RefObject } from "react";
import { weeksThatFit } from "./heatmap-layout";

/**
 * How many week columns fit in the element's width, kept up to date as the window is resized.
 * Starts at the 26-week default until the element has been measured.
 */
export function useFitWeeks(ref: RefObject<HTMLElement | null>): number {
  const [weeks, setWeeks] = useState<number>(domain.HEATMAP_DEFAULT_WEEKS);
  useEffect(() => {
    const el = ref.current;
    if (el === null || typeof ResizeObserver === "undefined") return undefined;
    const measure = (width: number) => {
      setWeeks((before) => {
        const next = weeksThatFit(width);
        return next === before ? before : next;
      });
    };
    measure(el.clientWidth);
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width !== undefined) measure(width);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, [ref]);
  return weeks;
}
