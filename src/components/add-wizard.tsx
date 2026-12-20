"use client";

import { motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { addRelativeAction, removePersonAction } from "@/app/(app)/actions";
import { displayName, firstName } from "@/lib/people";
import { useFamily } from "./family-context";
import { emptyPerson, type PersonFormValues, toInput } from "./person-form";

type Rel = "child" | "parent" | "sibling" | "spouse";
const STEPS = 6;

/** One question per screen, big answers, a visible Back button, and Undo after saving. */
export function AddWizard() {
  const fam = useFamily();
  const router = useRouter();
  const params = useSearchParams();
  const editable = fam.view.tree.role !== "viewer";
  const own = fam.ix.ids().filter((id) => !fam.isLinked(id) && fam.person(id));
  const initialAnchor = (() => {
    const want = params.get("untuk");
    return want && own.includes(fam.ix.canon(want)) ? fam.ix.canon(want) : (fam.selfId ?? own[0] ?? "");
  })();

  const [anchor, setAnchor] = useState(initialAnchor);
  // Opened from a "+ Tambah …" card in the tree: the relation is already chosen, so start at the name.
  const presetRel = (["child", "parent", "sibling", "spouse"] as const).find((r) => r === params.get("hubungan")) ?? null;
  const [rel, setRel] = useState<Rel | null>(presetRel);
  const [v, setV] = useState<PersonFormValues>(emptyPerson);
  const [step, setStep] = useState(presetRel ? 1 : 0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const firstField = useRef<HTMLInputElement>(null);
  const set = <K extends keyof PersonFormValues>(k: K, val: PersonFormValues[K]) => setV((s) => ({ ...s, [k]: val }));

  // biome-ignore lint/correctness/useExhaustiveDependencies: move focus to the new question each step
  useEffect(() => {
    firstField.current?.focus();
  }, [step]);

  const a = fam.person(anchor);
  if (!editable) return <div className="page"><p className="mut">Anda hanya bisa melihat pohon ini.</p></div>;
  if (!a) return <div className="page"><p className="mut">Belum ada orang di pohon.</p></div>;

  const parentCount = fam.ix.parents(anchor).filter((p) => !fam.isLinked(p)).length;
  const aName = anchor === fam.selfId ? "Anda" : firstName(a);
  const newName = v.givenName.trim().split(" ")[0] || "dia";

  const options: { k: Rel; title: string; hint: string; disabled?: string }[] = [
    { k: "child", title: "Anak", hint: `Anak dari ${aName}` },
    { k: "parent", title: "Orang tua", hint: "Ayah atau ibu", disabled: parentCount >= 2 ? "Ayah dan ibu sudah lengkap" : undefined },
    { k: "sibling", title: "Saudara kandung", hint: "Kakak atau adik", disabled: parentCount === 0 ? "Tambahkan orang tuanya dulu" : undefined },
    { k: "spouse", title: "Pasangan", hint: "Suami atau istri" },
  ];

  function validate(): string | null {
    if (step === 0 && !rel) return "Pilih dulu siapa yang ingin ditambahkan.";
    if (step === 1 && !v.givenName.trim()) return "Nama belum diisi. Tulis nama yang biasa dipakai keluarga.";
    if (step === 2 && v.sex === "U") return "Pilih laki-laki atau perempuan.";
    if (step === 3 && v.birthQualifier !== "unknown") {
      const y = Number(v.birthYear);
      if (!v.birthYear || !Number.isInteger(y) || y < 1000 || y > fam.view.currentYear) return "Tulis tahun dengan 4 angka, misalnya 1965. Atau pilih Tidak tahu.";
    }
    return null;
  }

  function next() {
    const e = validate();
    setError(e);
    if (!e) setStep((s) => s + 1);
  }

  async function save() {
    if (!rel) return;
    setBusy(true);
    setError(null);
    const res = await addRelativeAction(anchor, rel, toInput(v));
    setBusy(false);
    if (!res.ok) return setError(res.error);
    const id = res.data;
    fam.showToast({
      message: `${newName} sudah ditambahkan ke pohon.`,
      undo: async () => {
        const r = await removePersonAction(id);
        return r.ok ? undefined : r.error;
      },
    });
    fam.setFocusId(id);
    router.push("/pohon");
  }

  const yearMode = v.birthQualifier === "unknown" ? "unknown" : v.birthQualifier === "about" ? "about" : v.birthQualifier ? "year" : null;

  return (
    <div className="page">
      <div className="page-inner">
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
        <motion.div key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.25 }}>
          {step === 0 && (
            <>
              <h2 className="q">
                Siapa yang ingin ditambahkan untuk <b>{anchor === fam.selfId ? "Anda" : displayName(a)}</b>?
              </h2>
              <div className="stack">
                {options.map((o) => (
                  <button key={o.k} type="button" className="choice" aria-pressed={rel === o.k} disabled={!!o.disabled} onClick={() => setRel(o.k)}>
                    <span>
                      {o.title}
                      <small>{o.disabled ?? o.hint}</small>
                    </span>
                  </button>
                ))}
                <label className="lb" htmlFor="anchor" style={{ marginTop: 12 }}>
                  Atau tambahkan untuk orang lain
                </label>
                <select className="in" id="anchor" value={anchor} onChange={(e) => { setAnchor(e.target.value); setRel(null); }}>
                  {own.map((id) => {
                    const p = fam.person(id);
                    return p ? <option key={id} value={id}>{displayName(p)}{id === fam.selfId ? " (Anda)" : ""}</option> : null;
                  })}
                </select>
              </div>
            </>
          )}
          {step === 1 && (
            <>
              <h2 className="q">Siapa namanya?</h2>
              <div className="stack">
                <div>
                  <label className="lb" htmlFor="w-given">Nama depan</label>
                  <input ref={firstField} className="in" id="w-given" autoComplete="off" value={v.givenName} onChange={(e) => set("givenName", e.target.value)} placeholder="Contoh: Laras" />
                </div>
                <div>
                  <label className="lb" htmlFor="w-sur">Nama belakang atau marga (boleh kosong)</label>
                  <input className="in" id="w-sur" autoComplete="off" value={v.surname} onChange={(e) => set("surname", e.target.value)} />
                </div>
                <p className="hint-text">Gelar dan nama panggilan bisa ditambah nanti.</p>
              </div>
            </>
          )}
          {step === 2 && (
            <>
              <h2 className="q">{newName} laki-laki atau perempuan?</h2>
              <div className="stack">
                <button type="button" className="choice" aria-pressed={v.sex === "L"} onClick={() => set("sex", "L")}>Laki-laki</button>
                <button type="button" className="choice" aria-pressed={v.sex === "P"} onClick={() => set("sex", "P")}>Perempuan</button>
              </div>
            </>
          )}
          {step === 3 && (
            <>
              <h2 className="q">Kapan {newName} lahir?</h2>
              <div className="stack">
                <button type="button" className="choice" aria-pressed={yearMode === "year"} onClick={() => set("birthQualifier", "year")}>Saya tahu tahunnya</button>
                <button type="button" className="choice" aria-pressed={yearMode === "about"} onClick={() => set("birthQualifier", "about")}>Kira-kira (sekitar)</button>
                <button type="button" className="choice" aria-pressed={yearMode === "unknown"} onClick={() => set("birthQualifier", "unknown")}>Tidak tahu</button>
                {yearMode !== "unknown" && (
                  <div>
                    <label className="lb" htmlFor="w-year">Tahun lahir</label>
                    <input ref={firstField} className="in" id="w-year" inputMode="numeric" maxLength={4} value={v.birthYear} onChange={(e) => set("birthYear", e.target.value.replace(/\D/g, ""))} placeholder="Contoh: 1965" />
                  </div>
                )}
              </div>
            </>
          )}
          {step === 4 && (
            <>
              <h2 className="q">Apakah {newName} masih hidup?</h2>
              <div className="stack">
                <button type="button" className="choice" aria-pressed={!v.isDeceased} onClick={() => set("isDeceased", false)}>
                  <span>Ya, masih hidup<small>Datanya hanya terlihat lengkap oleh keluarga</small></span>
                </button>
                <button type="button" className="choice" aria-pressed={v.isDeceased} onClick={() => set("isDeceased", true)}>Sudah wafat</button>
              </div>
            </>
          )}
          {step === 5 && (
            <>
              <h2 className="q">{v.isDeceased ? `Kapan ${newName} wafat, dan di mana dimakamkan?` : `${newName} tinggal di kota mana sekarang?`}</h2>
              <div className="stack">
                {v.isDeceased ? (
                  <>
                    <div>
                      <label className="lb" htmlFor="w-death">Tahun wafat (boleh kosong)</label>
                      <input ref={firstField} className="in" id="w-death" inputMode="numeric" maxLength={4} value={v.deathYear} onChange={(e) => set("deathYear", e.target.value.replace(/\D/g, ""))} />
                    </div>
                    <div>
                      <label className="lb" htmlFor="w-burial">Tempat dimakamkan (boleh kosong)</label>
                      <input className="in" id="w-burial" value={v.burialPlace} onChange={(e) => set("burialPlace", e.target.value)} />
                    </div>
                  </>
                ) : (
                  <div>
                    <label className="lb" htmlFor="w-dom">Kota tempat tinggal (boleh kosong)</label>
                    <input ref={firstField} className="in" id="w-dom" value={v.domicile} onChange={(e) => set("domicile", e.target.value)} placeholder="Contoh: Yogyakarta" />
                  </div>
                )}
                <div className="card" style={{ marginTop: 8 }}>
                  <h3>Ringkasan</h3>
                  <dl className="facts" style={{ margin: 0 }}>
                    <dt>Nama</dt>
                    <dd>{[v.givenName, v.surname].filter(Boolean).join(" ")}</dd>
                    <dt>Hubungan</dt>
                    <dd>{options.find((o) => o.k === rel)?.title} dari {aName}</dd>
                    <dt>Lahir</dt>
                    <dd>{v.birthQualifier === "unknown" ? "Tidak diketahui" : `${v.birthQualifier === "about" ? "Sekitar " : ""}${v.birthYear}`}</dd>
                  </dl>
                </div>
              </div>
            </>
          )}
        </motion.div>
        <div className="wbar">
          {step > 0 ? (
            <button type="button" className="btn ghost" onClick={() => { setError(null); setStep((s) => s - 1); }}>Kembali</button>
          ) : (
            <span />
          )}
          {step < STEPS - 1 ? (
            <button type="button" className="btn" onClick={next}>Lanjut</button>
          ) : (
            <button type="button" className="btn" onClick={save} disabled={busy}>{busy ? "Menyimpan…" : "Simpan ke pohon"}</button>
          )}
        </div>
      </div>
    </div>
  );
}
