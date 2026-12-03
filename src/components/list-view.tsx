"use client";

import { useMemo, useState } from "react";
import { normalizeName } from "@/domain/matching";
import { displayName, lifeSpan } from "@/lib/people";
import { Avatar } from "./avatar";
import { useFamily } from "./family-context";

const ORDER = ["Anda", "Orang tua", "Saudara", "Pasangan", "Anak dan cucu", "Keluarga besar", "Keluarga pasangan", "Belum tersambung"] as const;

function groupFor(term: string | null, linked: boolean): (typeof ORDER)[number] {
  if (term === "Anda") return "Anda";
  if (!term) return "Belum tersambung";
  if (/^(ayah|ibu|orang tua)$/.test(term)) return "Orang tua";
  if (/^(kakak|adik|saudara)/.test(term)) return "Saudara";
  if (/^(suami|istri|pasangan)$/.test(term)) return "Pasangan";
  if (/^(anak|cucu|cicit)$/.test(term)) return "Anak dan cucu";
  if (linked || /mertua|ipar|besan|menantu|dari pasangan/.test(term)) return "Keluarga pasangan";
  return "Keluarga besar";
}

/** Everyone in one readable list, grouped from the viewer's point of view. */
export function ListView() {
  const fam = useFamily();
  const [q, setQ] = useState("");
  const rows = useMemo(
    () =>
      fam.ix.ids().map((id) => {
        const p = fam.person(id);
        const term = fam.termFor(id);
        return { id, p, term, group: groupFor(term, fam.isLinked(id)) };
      }),
    [fam],
  );
  const needle = normalizeName(q).join(" ");
  const shown = rows.filter((r) => r.p && (!needle || normalizeName(`${r.p.title ?? ""} ${r.p.givenName} ${r.p.surname ?? ""}`).join(" ").includes(needle)));

  return (
    <div className="page">
      <div className="page-inner">
        <label className="lb" htmlFor="cari">
          Cari nama
        </label>
        <input className="in" id="cari" type="search" placeholder="Contoh: Rina" autoComplete="off" value={q} onChange={(e) => setQ(e.target.value)} />
        <p className="hint-text">Ejaan lama juga ketemu: &quot;Soe&quot; sama dengan &quot;Su&quot;.</p>
        {ORDER.map((g) => {
          const items = shown.filter((r) => r.group === g).sort((a, b) => (a.p?.birthYear ?? 9999) - (b.p?.birthYear ?? 9999));
          if (!items.length) return null;
          return (
            <section key={g} aria-labelledby={`g-${g}`}>
              <h2 className="grp" id={`g-${g}`}>
                {g}
              </h2>
              {items.map(({ id, p, term }) =>
                p ? (
                  <button key={id} type="button" className="prow" onClick={() => fam.openPerson(id)}>
                    <Avatar person={p} linked={fam.isLinked(id)} />
                    <span className="t">
                      <b>{displayName(p)}</b>
                      <small>
                        {lifeSpan(p)}
                        {!p.isDeceased && p.domicile ? ` · ${p.domicile}` : ""}
                      </small>
                    </span>
                    {term && <span className={`tag${fam.isLinked(id) ? " lk" : ""}`}>{term}</span>}
                  </button>
                ) : null,
              )}
            </section>
          );
        })}
        {!shown.length && <p className="mut" style={{ marginTop: 20 }}>Tidak ada nama yang cocok dengan &quot;{q}&quot;.</p>}
      </div>
    </div>
  );
}
