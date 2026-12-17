"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { usePwa } from "./pwa-context";

const INSTALL_DISMISSED = "fam3:install-dismissed";
const INSTALL_SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;

type Notice = "update" | "install-native" | "install-ios" | null;

/**
 * "Versi baru tersedia" and "Pasang fam3" cards. Neither disappears on its own;
 * the reader closes them. In the app shell they sit at the top of the content,
 * under the header; on other pages they float at the top of the screen.
 */
export function PwaNotices({ inShell = false }: { inShell?: boolean }) {
  const { updateReady, applyUpdate, install, standalone } = usePwa();
  const reduce = useReducedMotion();
  const [updateHidden, setUpdateHidden] = useState(false);
  const [installOk, setInstallOk] = useState(false);
  const [ios, setIos] = useState(false);

  useEffect(() => {
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    let snoozed = false;
    try {
      snoozed = Date.now() - Number(localStorage.getItem(INSTALL_DISMISSED) ?? 0) < INSTALL_SNOOZE_MS;
    } catch {}
    const ua = navigator.userAgent;
    const isIos = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    // iOS has no install prompt; only Safari can add to the home screen.
    setIos(isIos && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua));
    setInstallOk(coarse && !snoozed);
  }, []);

  function snoozeInstall() {
    setInstallOk(false);
    try {
      localStorage.setItem(INSTALL_DISMISSED, String(Date.now()));
    } catch {}
  }

  let notice: Notice = null;
  if (updateReady && !updateHidden) notice = "update";
  else if (inShell && installOk && !standalone) notice = install ? "install-native" : ios ? "install-ios" : null;

  return (
    <div className={inShell ? "pwa-slot" : "pwa-slot float"}>
      <AnimatePresence>
        {notice && (
          <motion.div
            key={notice}
            className={notice === "update" ? "pwa-card update" : "pwa-card"}
            role={notice === "update" ? "alert" : "status"}
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: -12 }}
            transition={{ duration: 0.22, ease: [0.2, 0.8, 0.2, 1] }}
          >
            {notice === "update" && (
              <>
                <p>
                  <b>Versi baru fam3 tersedia.</b>
                  <br />
                  {inShell ? "Tarik layar ke bawah untuk memperbarui, atau ketuk tombol ini." : "Ketuk Perbarui untuk memuat versi terbaru."}
                </p>
                <div className="pwa-actions">
                  <button type="button" className="btn" onClick={applyUpdate}>
                    Perbarui sekarang
                  </button>
                  <button type="button" className="btn ghost" onClick={() => setUpdateHidden(true)}>
                    Nanti
                  </button>
                </div>
              </>
            )}
            {notice === "install-native" && (
              <>
                <p>
                  <b>Pasang fam3 di layar utama</b>
                  <br />
                  Buka pohon keluarga dengan sekali ketuk, seperti aplikasi biasa.
                </p>
                <div className="pwa-actions">
                  <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                      if (await install?.()) snoozeInstall();
                    }}
                  >
                    Pasang
                  </button>
                  <button type="button" className="btn ghost" onClick={snoozeInstall}>
                    Nanti
                  </button>
                </div>
              </>
            )}
            {notice === "install-ios" && (
              <>
                <p>
                  <b>Pasang fam3 di layar utama</b>
                  <br />
                  Ketuk tombol <b>Bagikan</b> di Safari, lalu pilih <b>Tambah ke Layar Utama</b>.
                </p>
                <div className="pwa-actions">
                  <button type="button" className="btn ghost" onClick={snoozeInstall}>
                    Mengerti
                  </button>
                </div>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Shows the notices on pages outside the app shell (landing, sign-in, start). */
export function PwaRootNotices() {
  const { shellActive } = usePwa();
  return shellActive ? null : <PwaNotices />;
}
