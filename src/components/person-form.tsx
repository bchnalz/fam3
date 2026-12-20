"use client";

import { useState } from "react";
import type { VisiblePerson } from "@/domain/privacy";

export interface PersonFormValues {
  title: string;
  givenName: string;
  surname: string;
  sex: "L" | "P" | "U";
  birthYear: string;
  birthQualifier: "exact" | "year" | "about" | "before" | "after" | "unknown";
  birthPlace: string;
  isDeceased: boolean;
  deathYear: string;
  burialPlace: string;
  domicile: string;
}

export const emptyPerson: PersonFormValues = {
  title: "", givenName: "", surname: "", sex: "U", birthYear: "", birthQualifier: "year", birthPlace: "",
  isDeceased: false, deathYear: "", burialPlace: "", domicile: "",
};

export function fromPerson(p: VisiblePerson): PersonFormValues {
  return {
    title: p.title ?? "", givenName: p.givenName, surname: p.surname ?? "", sex: p.sex,
    birthYear: p.birthYear?.toString() ?? "", birthQualifier: p.birthQualifier ?? "year", birthPlace: p.birthPlace ?? "",
    isDeceased: p.isDeceased, deathYear: p.deathYear?.toString() ?? "", burialPlace: p.burialPlace ?? "", domicile: p.domicile ?? "",
  };
}

/** Shape sent to server actions; the server validates it again with Zod. */
export function toInput(v: PersonFormValues) {
  const year = (s: string) => (s.trim() ? Number(s) : null);
  return {
    title: v.title, givenName: v.givenName, surname: v.surname, sex: v.sex,
    birthYear: v.birthQualifier === "unknown" ? null : year(v.birthYear), birthQualifier: v.birthQualifier,
    birthPlace: v.birthPlace, isDeceased: v.isDeceased, deathYear: year(v.deathYear), burialPlace: v.burialPlace, domicile: v.domicile,
  };
}

/** Everything on one screen, for editing an existing person. */
export function PersonForm({ initial, onSubmit, onCancel, submitLabel = "Simpan", self = false }: {
  initial: PersonFormValues;
  /** Editing oneself: never offer "Sudah wafat". */
  self?: boolean;
  onSubmit: (v: PersonFormValues) => Promise<string | null>;
  onCancel: () => void;
  submitLabel?: string;
}) {
  const [v, setV] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof PersonFormValues>(k: K, val: PersonFormValues[K]) => setV((s) => ({ ...s, [k]: val }));
  const text = (k: "title" | "givenName" | "surname" | "birthPlace" | "burialPlace" | "domicile" | "birthYear" | "deathYear", label: string, extra?: React.InputHTMLAttributes<HTMLInputElement>) => (
    <div>
      <label className="lb" htmlFor={`pf-${k}`}>{label}</label>
      <input className="in" id={`pf-${k}`} value={v[k]} onChange={(e) => set(k, e.target.value)} {...extra} />
    </div>
  );

  return (
    <form
      className="stack"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(await onSubmit(v));
        setBusy(false);
      }}
    >
      {error && <p className="err" role="alert">{error}</p>}
      {text("givenName", "Nama depan", { required: true, autoComplete: "off" })}
      {text("surname", "Nama belakang atau marga (boleh kosong)")}
      {text("title", "Gelar (misalnya H., Hj., Raden)")}
      <fieldset className="stack" style={{ border: 0, padding: 0, margin: 0 }}>
        <legend className="lb">Jenis kelamin</legend>
        <div className="row2">
          <button type="button" className="choice" aria-pressed={v.sex === "L"} onClick={() => set("sex", "L")}>Laki-laki</button>
          <button type="button" className="choice" aria-pressed={v.sex === "P"} onClick={() => set("sex", "P")}>Perempuan</button>
        </div>
      </fieldset>
      <div className="row2">
        {text("birthYear", "Tahun lahir", { inputMode: "numeric", maxLength: 4 })}
        <div>
          <label className="lb" htmlFor="pf-q">Ketepatan</label>
          <select className="in" id="pf-q" value={v.birthQualifier} onChange={(e) => set("birthQualifier", e.target.value as PersonFormValues["birthQualifier"])}>
            <option value="year">Pasti</option>
            <option value="about">Sekitar</option>
            <option value="before">Sebelum</option>
            <option value="after">Setelah</option>
            <option value="unknown">Tidak tahu</option>
          </select>
        </div>
      </div>
      {text("birthPlace", "Tempat lahir")}
      {!self && <div className="row2">
        <button type="button" className="choice" aria-pressed={!v.isDeceased} onClick={() => set("isDeceased", false)}>Masih hidup</button>
        <button type="button" className="choice" aria-pressed={v.isDeceased} onClick={() => set("isDeceased", true)}>Sudah wafat</button>
      </div>}
      {v.isDeceased ? (
        <>
          {text("deathYear", "Tahun wafat", { inputMode: "numeric", maxLength: 4 })}
          {text("burialPlace", "Tempat dimakamkan")}
        </>
      ) : (
        text("domicile", "Kota tempat tinggal sekarang")
      )}
      <div className="wbar">
        <button type="button" className="btn ghost" onClick={onCancel}>Batal</button>
        <button type="submit" className="btn" disabled={busy}>{busy ? "Menyimpan…" : submitLabel}</button>
      </div>
    </form>
  );
}
