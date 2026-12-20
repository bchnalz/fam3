"use client";

import { useSyncExternalStore } from "react";

/** Reader-chosen base text sizes (px). 18 is the default; the "Aa" control cycles through them. */
export const TEXT_SIZES = [18, 21, 24] as const;
const BASE = 18;
const EVENT = "fam3:fs";

function read(): number {
  const px = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
  return Number.isFinite(px) && px > 0 ? px : BASE;
}

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}

/** Current base text size in px. The pre-paint script in the root layout restores a saved choice. */
export function useTextSize(): number {
  return useSyncExternalStore(subscribe, read, () => BASE);
}

/** Text size as a factor of the default, for things drawn in px (the tree's card grid). */
export function useTextScale(): number {
  return useTextSize() / BASE;
}

export function setTextSize(px: number) {
  document.documentElement.style.setProperty("--fs", `${px}px`);
  try {
    localStorage.setItem("fam3:fs", String(px));
  } catch {}
  window.dispatchEvent(new Event(EVENT));
}
