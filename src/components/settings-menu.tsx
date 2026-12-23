"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { demoSignOut } from "@/app/masuk/actions";
import { setTextSize, TEXT_SIZES, useTextSize } from "./text-size";

export type AuthMode = "neon" | "demo";

/**
 * The "Aa" button opens one small menu: text size, who is signed in, and Keluar.
 * Keluar matters on a tablet shared by a whole family.
 */
export function SettingsMenu({ viewerName, viewerEmail, authMode }: { viewerName: string; viewerEmail: string; authMode: AuthMode }) {
  const fs = useTextSize();
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    setLeaving(true);
    setError(null);
    try {
      if (authMode === "neon") {
        const { authClient } = await import("@/lib/auth/client");
        await authClient.signOut();
        router.replace("/masuk");
        router.refresh();
      } else {
        await demoSignOut();
      }
    } catch {
      setLeaving(false);
      setError("Belum berhasil keluar. Periksa koneksi, lalu coba lagi.");
    }
  }

  return (
    <>
      <button type="button" className="pill" onClick={() => ref.current?.showModal()} aria-haspopup="dialog" aria-label={`Ukuran teks dan akun. Ukuran teks ${fs}`}>
        Aa {fs}
      </button>
      <dialog ref={ref} className="dialog" aria-labelledby="settings-title">
        <h2 id="settings-title" style={{ margin: "0 0 14px", fontSize: "1.3rem", lineHeight: 1.2 }}>Tampilan dan akun</h2>
        <fieldset className="sizes">
          <legend className="lb">Ukuran teks</legend>
          <div className="sizes-row">
            {TEXT_SIZES.map((s) => (
              <button key={s} type="button" className="choice" aria-pressed={fs === s} onClick={() => setTextSize(s)} style={{ fontSize: `${s}px` }}>
                Aa {s}
              </button>
            ))}
          </div>
        </fieldset>
        <p className="mut" style={{ margin: "18px 0 4px" }}>Masuk sebagai</p>
        <p style={{ margin: "0 0 16px", fontWeight: 700, overflowWrap: "anywhere" }}>
          {viewerName}
          {viewerEmail && viewerEmail !== viewerName && (
            <>
              <br />
              <small className="mut">{viewerEmail}</small>
            </>
          )}
        </p>
        {error && (
          <p className="err" role="alert">
            {error}
          </p>
        )}
        <div className="stack">
          <button type="button" className="btn danger" onClick={signOut} disabled={leaving}>
            {leaving ? "Keluar…" : "Keluar"}
          </button>
          <button type="button" className="btn ghost" onClick={() => ref.current?.close()}>
            Tutup
          </button>
        </div>
      </dialog>
    </>
  );
}
