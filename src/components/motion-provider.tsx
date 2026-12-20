"use client";

import { MotionConfig } from "motion/react";

/**
 * Follow the device's "reduce motion" setting for every Motion animation: slides and
 * transforms are skipped, short fades stay. Components that animate size or position
 * through other properties (the tree) also check useReducedMotion themselves.
 */
export function MotionProvider({ children }: { children: React.ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
