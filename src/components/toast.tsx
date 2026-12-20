"use client";

import { AnimatePresence, motion } from "motion/react";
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
          <span>{toast.message}</span>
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
