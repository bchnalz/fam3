"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";

/** Captured `beforeinstallprompt` (Chromium only; not in the DOM typings). */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface PwaCtx {
  /** A new version is installed and waiting for the reader's go-ahead. */
  updateReady: boolean;
  /** Switch to the waiting version and reload. */
  applyUpdate: () => void;
  /** Ask the browser to look for a new /sw.js now. */
  checkForUpdate: () => Promise<void>;
  /** Native install dialog, when the browser offers one (Android Chrome, desktop Chromium). */
  install: (() => Promise<boolean>) | null;
  /** Running as an installed app (home screen icon). */
  standalone: boolean;
  /** Set while the app shell is on screen, so it shows the notices in its own slot. */
  setShellActive: (on: boolean) => void;
  shellActive: boolean;
}

const Ctx = createContext<PwaCtx | null>(null);

const CHECK_EVERY_MS = 15 * 60 * 1000;

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const [waiting, setWaiting] = useState<ServiceWorker | null>(null);
  const [installEvent, setInstallEvent] = useState<InstallPromptEvent | null>(null);
  const [standalone, setStandalone] = useState(false);
  const [shellActive, setShellActive] = useState(false);
  const regRef = useRef<ServiceWorkerRegistration | null>(null);
  const applying = useRef(false);

  useEffect(() => {
    const mq = window.matchMedia("(display-mode: standalone)");
    const sync = () => setStandalone(mq.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true);
    sync();
    mq.addEventListener("change", sync);

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as InstallPromptEvent);
    };
    const onInstalled = () => setInstallEvent(null);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      mq.removeEventListener("change", sync);
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  useEffect(() => {
    // The dev server rebuilds on every save; a worker there only gets in the way.
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    let cancelled = false;

    const track = (worker: ServiceWorker | null) => {
      if (!worker) return;
      const settle = () => {
        // Only an *update* waits: with no controller this is the first install.
        if (worker.state === "installed" && sw.controller) setWaiting(worker);
      };
      settle();
      worker.addEventListener("statechange", settle);
    };

    sw.register("/sw.js", { scope: "/", updateViaCache: "none" })
      .then((reg) => {
        if (cancelled) return;
        regRef.current = reg;
        if (reg.waiting && sw.controller) setWaiting(reg.waiting);
        track(reg.installing);
        reg.addEventListener("updatefound", () => track(reg.installing));
      })
      .catch(() => {});

    // Reload once the new worker takes over, but only when the reader asked for it.
    const onControllerChange = () => {
      if (applying.current) window.location.reload();
    };
    sw.addEventListener("controllerchange", onControllerChange);

    const check = () => {
      if (document.visibilityState === "visible" && navigator.onLine) regRef.current?.update().catch(() => {});
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("online", check);
    const timer = window.setInterval(check, CHECK_EVERY_MS);

    return () => {
      cancelled = true;
      sw.removeEventListener("controllerchange", onControllerChange);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("online", check);
      window.clearInterval(timer);
    };
  }, []);

  const applyUpdate = useCallback(() => {
    applying.current = true;
    if (waiting) {
      waiting.postMessage({ type: "SKIP_WAITING" });
      // Safety net if controllerchange never arrives (e.g. the worker was replaced again).
      window.setTimeout(() => window.location.reload(), 3000);
    } else {
      window.location.reload();
    }
  }, [waiting]);

  const checkForUpdate = useCallback(async () => {
    try {
      await regRef.current?.update();
    } catch {}
  }, []);

  const install = useMemo(() => {
    if (!installEvent) return null;
    return async () => {
      await installEvent.prompt();
      const { outcome } = await installEvent.userChoice;
      setInstallEvent(null);
      return outcome === "accepted";
    };
  }, [installEvent]);

  const value = useMemo<PwaCtx>(
    () => ({ updateReady: waiting !== null, applyUpdate, checkForUpdate, install, standalone, setShellActive, shellActive }),
    [waiting, applyUpdate, checkForUpdate, install, standalone, shellActive],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePwa(): PwaCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("usePwa outside PwaProvider");
  return ctx;
}
