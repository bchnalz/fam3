"use client";

import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { startTreeAction } from "@/app/(app)/actions";
import { emptyPerson, type PersonFormValues, toInput } from "@/components/person-form";

const STEPS = 4;

/** First run: one question per screen, a visible Back button, nothing optional blocks the way. */
export function StartForm({ suggestedName }: { suggestedName: string }) {
  const router = useRouter();
  const [given, ...rest] = suggestedName.includes("@") ? [""] : suggestedName.split(" ");
  const [v, setV] = useState<PersonFormValues>({ ...emptyPerson, givenName: given ?? "", surname: rest.join(" ") });
  const [step, setStep] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const set = <K extends keyof PersonFormValues>(k: K, val: PersonFormValues[K]) => setV((s) => ({ ...s, [k]: val }));

  // biome-ignore lint/correctness/useExhaustiveDependencies: move focus to the new question each step
  useEffect(() => {
    field.current?.focus();
  }, [step]);

  function problem(): string | null {
    if (step === 0 && !v.givenName.trim()) return "Tulis nama Anda dulu.";
    if (step === 1 && v.sex === "U") return "Pilih laki-laki atau perempuan.";
    if (step === 2) {
      const y = Number(v.birthYear);
      if (!/^\d{4}$/.test(v.birthYear) || y < 1900 || y > new Date().getFullYear()) return "Tulis tahun lahir dengan 4 angka, misalnya 1965.";
    }
    return null;
  }

  async function next() {
    const p = problem();
    setError(p);
    if (p) return;
    if (step < STEPS - 1) return setStep(step + 1);
    setBusy(true);
    const res = await startTreeAction({ ...toInput(v), isDeceased: false });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    router.replace("/pohon");
  }

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        next();
      }}
    >
      <p className="mut" style={{ margin: 0 }}>
        Langkah {step + 1} dari {STEPS}
      </p>
      <div className="prog" role="progressbar" aria-valuemin={1} aria-valuemax={STEPS} aria-valuenow={step + 1} aria-label="Kemajuan">
        <i style={{ width: `${((step + 1) / STEPS) * 100}%` }} />
      </div>
      {error && (
        <p className="err" role="alert">
          {error}
        </p>
      )}
      <motion.div key={step} className="stack" initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }}>
        {step === 0 && (
          <>
            <h2 className="q">Siapa nama Anda?</h2>
            <div>
              <label className="lb" htmlFor="s-given">Nama depan</label>
              <input ref={field} className="in" id="s-given" autoComplete="given-name" value={v.givenName} onChange={(e) => set("givenName", e.target.value)} />
            </div>
            <div>
              <label className="lb" htmlFor="s-sur">Nama belakang atau marga (boleh kosong)</label>
              <input className="in" id="s-sur" autoComplete="family-name" value={v.surname} onChange={(e) => set("surname", e.target.value)} />
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <h2 className="q">Anda laki-laki atau perempuan?</h2>
            <button type="button" className="choice" aria-pressed={v.sex === "L"} onClick={() => set("sex", "L")}>Laki-laki</button>
            <button type="button" className="choice" aria-pressed={v.sex === "P"} onClick={() => set("sex", "P")}>Perempuan</button>
          </>
        )}
        {step === 2 && (
          <>
            <h2 className="q">Tahun berapa Anda lahir?</h2>
            <div>
              <label className="lb" htmlFor="s-year">Tahun lahir</label>
              <input ref={field} className="in" id="s-year" inputMode="numeric" maxLength={4} placeholder="Contoh: 1965" value={v.birthYear} onChange={(e) => set("birthYear", e.target.value.replace(/\D/g, ""))} />
            </div>
            <p className="hint-text">Dipakai untuk mengenali Anda saat pohon disambung dengan keluarga lain.</p>
          </>
        )}
        {step === 3 && (
          <>
            <h2 className="q">Di kota mana Anda tinggal sekarang?</h2>
            <div>
              <label className="lb" htmlFor="s-dom">Kota tempat tinggal (boleh kosong)</label>
              <input ref={field} className="in" id="s-dom" autoComplete="address-level2" placeholder="Contoh: Surabaya" value={v.domicile} onChange={(e) => set("domicile", e.target.value)} />
            </div>
            <p className="hint-text">Hanya keluarga di pohon Anda sendiri yang bisa melihatnya.</p>
          </>
        )}
      </motion.div>
      <div className="wbar">
        <button type="button" className="btn ghost" onClick={() => (step === 0 ? router.push("/") : (setError(null), setStep(step - 1)))}>
          Kembali
        </button>
        <button type="submit" className="btn" disabled={busy}>
          {step < STEPS - 1 ? "Lanjut" : busy ? "Membuat pohon…" : "Buat pohon saya"}
        </button>
      </div>
    </form>
  );
}
