"use client";

import { motion } from "motion/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { relate, stepLabel } from "@/domain/relationship";
import { displayName, firstName } from "@/lib/people";
import { Avatar } from "./avatar";
import { useFamily } from "./family-context";

/** "Dia itu siapanya saya?" Pick two people, get the term and the path between them. */
export function RelationView() {
  const fam = useFamily();
  const params = useSearchParams();
  const ids = fam.ix.ids().filter((id) => fam.person(id));
  const sorted = [...ids].sort((a, b) => displayName(fam.person(a) as never).localeCompare(displayName(fam.person(b) as never), "id"));
  const [a, setA] = useState(fam.selfId ?? ids[0] ?? "");
  const [b, setB] = useState(() => {
    const want = params.get("dengan");
    return want && fam.person(want) ? fam.ix.canon(want) : (ids.find((x) => x !== a) ?? "");
  });
  const r = a && b ? relate(fam.ix, a, b) : null;
  const pa = fam.person(a);
  const pb = fam.person(b);
  const who = a === fam.selfId ? "Anda" : pa ? firstName(pa) : "";

  const select = (id: string, value: string, set: (v: string) => void, label: string) => (
    <div>
      <label className="lb" htmlFor={id}>
        {label}
      </label>
      <select className="in" id={id} value={value} onChange={(e) => set(e.target.value)}>
        {sorted.map((x) => {
          const p = fam.person(x);
          return p ? (
            <option key={x} value={x}>
              {displayName(p)}
              {x === fam.selfId ? " (Anda)" : ""}
            </option>
          ) : null;
        })}
      </select>
    </div>
  );

  return (
    <div className="page">
      <div className="page-inner">
        <p className="mut">Pilih dua orang. fam3 menjelaskan hubungannya dengan istilah keluarga sehari-hari.</p>
        <div className="stack">
          {select("ra", a, setA, "Orang pertama")}
          {select("rb", b, setB, "Orang kedua")}
        </div>
        {pb && r ? (
          <div className="result" aria-live="polite">
            <div className="big">
              {a === b ? "Itu orang yang sama" : `${firstName(pb)} adalah ${r.term} ${who}`}
            </div>
            <ol className="chain">
              {r.path.map((id, i) => {
                const p = fam.person(id);
                if (!p) return null;
                return (
                  <motion.li key={id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1, duration: 0.25 }}>
                    <Avatar person={p} linked={fam.isLinked(id)} />
                    <span>
                      <b>{id === fam.selfId ? "Anda" : firstName(p)}</b>
                      {i > 0 && (
                        <>
                          <br />
                          <small>{stepLabel(fam.ix, r.path[i - 1] as string, id)}</small>
                        </>
                      )}
                    </span>
                  </motion.li>
                );
              })}
            </ol>
          </div>
        ) : (
          pb && (
            <div className="result">
              <div className="big">Belum ditemukan hubungan</div>
              <p className="mut" style={{ margin: "8px 0 12px" }}>
                Mungkin keluarganya ada di pohon lain yang belum tersambung.
              </p>
              <Link className="btn link" href="/sambung">
                Sambungkan pohon
              </Link>
            </div>
          )
        )}
      </div>
    </div>
  );
}
