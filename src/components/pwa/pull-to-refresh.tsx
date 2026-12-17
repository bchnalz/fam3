"use client";

import { useRouter } from "next/navigation";
import { type RefObject, useEffect, useRef, useState, useTransition } from "react";
import { usePwa } from "./pwa-context";

const THRESHOLD = 72; // px of (damped) pull needed to refresh
const MAX_PULL = 120;
const MIN_SPIN_MS = 600;

type Phase = "idle" | "pulling" | "armed" | "refreshing";

/**
 * Pull down to refresh, for the app shell. Pages scroll inside `.page` and the tree
 * canvas captures every touch, so the browser's own pull-to-refresh never fires
 * (and an installed app has none). A pull starts:
 *  - on a `.page` that is scrolled to the very top, or
 *  - anywhere on the header (the only way on the tree, where dragging pans).
 * If a new version is waiting, releasing installs it; otherwise the page's data
 * reloads from the server. The update card has a button for the same thing.
 */
export function PullToRefresh({ areaRef }: { areaRef: RefObject<HTMLElement | null> }) {
  const router = useRouter();
  const { updateReady, applyUpdate, checkForUpdate } = usePwa();
  const [pull, setPull] = useState(0);
  const [phase, setPhase] = useState<Phase>("idle");
  const [pending, startTransition] = useTransition();
  const [spinning, setSpinning] = useState(false);

  // Latest values for the native listeners, which are bound once.
  const live = useRef({ updateReady, applyUpdate, checkForUpdate, busy: false });
  live.current = { updateReady, applyUpdate, checkForUpdate, busy: spinning || pending };

  useEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    let startX = 0;
    let startY = 0;
    let scroller: HTMLElement | null = null;
    let tracking = false;
    let engaged = false;
    let current = 0;

    const reset = () => {
      tracking = false;
      engaged = false;
      current = 0;
      setPull(0);
      setPhase("idle");
    };

    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 1 || live.current.busy) return;
      const target = e.target as Element | null;
      if (!target || target.closest("dialog, input, textarea, select, [data-no-pull]")) return;
      const fromHeader = target.closest(".top");
      scroller = fromHeader ? null : (target.closest(".page") as HTMLElement | null);
      if (!fromHeader && (!scroller || scroller.scrollTop > 0)) return;
      const t = e.touches[0];
      if (!t) return;
      startX = t.clientX;
      startY = t.clientY;
      tracking = true;
      engaged = false;
    };

    const onMove = (e: TouchEvent) => {
      if (!tracking) return;
      const t = e.touches[0];
      if (!t || e.touches.length !== 1) return reset();
      const dx = t.clientX - startX;
      const dy = t.clientY - startY;
      if (!engaged) {
        if (dy < -4 || Math.abs(dx) > Math.abs(dy)) {
          tracking = false; // scrolling up or swiping sideways: not ours
          return;
        }
        if (dy < 10) return;
        if (scroller && scroller.scrollTop > 0) {
          tracking = false;
          return;
        }
        engaged = true;
        startY = t.clientY; // start the rubber band from here, no jump
      }
      if (e.cancelable) e.preventDefault(); // keep the page still while pulling
      const raw = Math.max(0, t.clientY - startY);
      current = Math.min(MAX_PULL, raw * 0.55);
      setPull(current);
      setPhase(current >= THRESHOLD ? "armed" : "pulling");
    };

    const onEnd = () => {
      if (!tracking) return;
      const go = engaged && current >= THRESHOLD;
      tracking = false;
      engaged = false;
      if (!go) return reset();
      setPull(THRESHOLD * 0.75);
      setPhase("refreshing");
      void refresh();
    };

    const refresh = async () => {
      if (live.current.updateReady) {
        live.current.applyUpdate(); // reloads the page
        return;
      }
      setSpinning(true);
      const started = Date.now();
      startTransition(() => router.refresh());
      await live.current.checkForUpdate();
      const wait = MIN_SPIN_MS - (Date.now() - started);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      setSpinning(false);
    };

    area.addEventListener("touchstart", onStart, { passive: true });
    area.addEventListener("touchmove", onMove, { passive: false });
    area.addEventListener("touchend", onEnd);
    area.addEventListener("touchcancel", reset);
    return () => {
      area.removeEventListener("touchstart", onStart);
      area.removeEventListener("touchmove", onMove);
      area.removeEventListener("touchend", onEnd);
      area.removeEventListener("touchcancel", reset);
    };
  }, [areaRef, router]);

  // Done refreshing (data back and minimum spin over): tuck the indicator away.
  useEffect(() => {
    if (phase === "refreshing" && !spinning && !pending) {
      setPull(0);
      setPhase("idle");
    }
  }, [phase, spinning, pending]);

  const label =
    phase === "refreshing"
      ? updateReady
        ? "Memasang versi baru…"
        : "Memperbarui…"
      : phase === "armed"
        ? updateReady
          ? "Lepaskan untuk memasang versi baru"
          : "Lepaskan untuk memperbarui"
        : updateReady
          ? "Tarik untuk memasang versi baru"
          : "Tarik untuk memperbarui";

  const dragging = phase === "pulling" || phase === "armed";
  return (
    <div
      className="ptr"
      data-phase={phase}
      aria-hidden={phase === "idle"}
      style={{
        transform: `translate(-50%, ${pull - 56}px)`,
        opacity: Math.min(1, pull / 40),
        transition: dragging ? "none" : undefined,
      }}
    >
      <span className="ptr-ic" style={{ transform: phase === "refreshing" ? undefined : `rotate(${Math.min(1, pull / THRESHOLD) * 180}deg)` }}>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {phase === "refreshing" ? <path d="M21 12a9 9 0 1 1-3-6.7" /> : <path d="M12 5v14M6 13l6 6 6-6" />}
        </svg>
      </span>
      <span role="status" aria-live="polite">
        {phase === "idle" ? "" : label}
      </span>
    </div>
  );
}
