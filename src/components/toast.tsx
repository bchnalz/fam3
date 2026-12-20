"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { useFamily } from "./family-context";

/** Messages stay until closed (no auto-dismiss), so nobody misses "Urungkan". */
export function Toast() {
  const { toast, showToast } = useFamily();
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          className="toast"
          role="status"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 16 }}
          transition={{ duration: 0.2 }}
        >
          <KeepClear />
          <span>{toast.message}</span>
          {toast.action && (
            <Link href={toast.action.href} onClick={() => showToast(null)}>
              {toast.action.label}
            </Link>
          )}
          {toast.undo && (
            <button
              type="button"
              onClick={async () => {
                const failed = await toast.undo?.();
                showToast(failed ? { message: failed } : null);
              }}
            >
              Urungkan
            </button>
          )}
          <button type="button" onClick={() => showToast(null)}>
            Tutup
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * The toast floats over the bottom of the page. Publish how much of the page it covers
 * (--toast-clear), so controls pinned there (the tree's zoom buttons) can move above it.
 */
function KeepClear() {
  const probe = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const toast = probe.current?.parentElement;
    const main = document.querySelector(".main");
    if (!toast || !main) return;
    const root = document.documentElement;
    const update = () => {
      const covered = main.getBoundingClientRect().bottom - toast.getBoundingClientRect().top;
      root.style.setProperty("--toast-clear", `${Math.max(0, Math.ceil(covered) + 12)}px`);
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(toast);
    window.addEventListener("resize", update);
    return () => {
      ro.disconnect();
      window.removeEventListener("resize", update);
      root.style.removeProperty("--toast-clear");
    };
  }, []);
  return <span ref={probe} hidden />;
}
