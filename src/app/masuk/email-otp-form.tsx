"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth/client";

/** Passwordless sign-in: email, then a 6-digit code. Also Google. */
export function EmailOtpForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await authClient.emailOtp.sendVerificationOtp({ email, type: "sign-in" });
    setBusy(false);
    if (error) setError("Kode belum terkirim. Periksa alamat email Anda, lalu coba lagi.");
    else setSent(true);
  }

  async function verify(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await authClient.signIn.emailOtp({ email, otp });
    setBusy(false);
    if (error) setError("Kode salah atau sudah kedaluwarsa. Minta kode baru bila perlu.");
    else router.replace("/pohon");
  }

  return (
    <div className="stack">
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      {!sent ? (
        <form onSubmit={send} className="stack">
          <div>
            <label className="lb" htmlFor="email">
              Alamat email
            </label>
            <input className="in" id="email" type="email" inputMode="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <button type="submit" className="btn" disabled={busy}>
            {busy ? "Mengirim…" : "Kirim kode"}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="stack">
          <div>
            <label className="lb" htmlFor="otp">
              Kode 6 angka dari email
            </label>
            <input className="in" id="otp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
            <p className="hint-text">Dikirim ke {email}. Cek juga folder spam.</p>
          </div>
          <button type="submit" className="btn" disabled={busy || otp.length !== 6}>
            {busy ? "Memeriksa…" : "Masuk"}
          </button>
          <button type="button" className="btn ghost" onClick={() => setSent(false)}>
            Ganti email
          </button>
        </form>
      )}
      <button type="button" className="btn ghost" onClick={() => authClient.signIn.social({ provider: "google", callbackURL: "/pohon" })}>
        Masuk dengan Google
      </button>
    </div>
  );
}
