"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { removePersonAction, restorePersonAction, setPhotoAction, updatePersonAction } from "@/app/(app)/actions";
import { isLiving } from "@/domain/privacy";
import { capitalize, displayName, firstName, fullName } from "@/lib/people";
import { resizePhoto } from "@/lib/photo";
import { Avatar } from "./avatar";
import { useFamily } from "./family-context";
import { Icon } from "./icons";
import { fromPerson, PersonForm, toInput } from "./person-form";

/** Full details of one person, opened by tapping an expanded card or a list row. */
export function PersonDialog() {
  const fam = useFamily();
  const { openId, openPerson, ix, view } = fam;
  const ref = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [mode, setMode] = useState<"view" | "edit" | "confirm">("view");
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const p = openId ? fam.person(openId) : undefined;

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (p && !d.open) {
      setMode("view");
      setError(null);
      d.showModal();
    } else if (!p && d.open) d.close();
  }, [p]);

  if (!p || !openId) return <dialog ref={ref} className="dialog" onClose={() => openPerson(null)} />;

  const linked = fam.isLinked(openId);
  const editable = !linked && view.tree.role !== "viewer";
  const term = fam.termFor(openId);
  const parents = ix.parents(openId).map((id) => fam.person(id)).filter((x) => !!x);
  const spouses = ix.spouses(openId).map((id) => fam.person(id)).filter((x) => !!x);
  const kids = ix.children(openId).map((id) => fam.person(id)).filter((x) => !!x);
  const names = (xs: typeof parents) => xs.map((x) => firstName(x)).join(", ");
  const living = isLiving(p, view.currentYear);
  const close = () => openPerson(null);

  async function choosePhoto(file: File | undefined) {
    if (!file || !openId) return;
    setError(null);
    try {
      const res = await setPhotoAction(openId, await resizePhoto(file));
      if (!res.ok) setError(res.error);
    } catch {
      setError("Foto tidak bisa dibaca. Coba pilih foto lain.");
    }
  }

  async function remove() {
    if (!openId) return;
    const res = await removePersonAction(openId);
    if (!res.ok) return setError(res.error);
    const id = openId;
    close();
    fam.showToast({
      message: `${firstName(p as NonNullable<typeof p>)} dihapus dari pohon.`,
      undo: async () => {
        const r = await restorePersonAction(id);
        return r.ok ? undefined : r.error;
      },
    });
  }

  return (
    <dialog ref={ref} className="dialog" aria-labelledby="pd-name" onClose={close}>
      {mode === "edit" ? (
        <>
          <h2 id="pd-name" style={{ marginTop: 0 }}>Ubah data {firstName(p)}</h2>
          <PersonForm
            self={term === "Anda"}
            initial={fromPerson(p)}
            onCancel={() => setMode("view")}
            onSubmit={async (v) => {
              const res = await updatePersonAction(openId, toInput(v));
              if (!res.ok) return res.error;
              setMode("view");
              return null;
            }}
          />
        </>
      ) : (
        <>
          <div className="hero">
            <Avatar person={p} linked={linked} />
            <div>
              <h2 id="pd-name">{displayName(p)}</h2>
              <span className={`tag${linked ? " lk" : ""}`}>{term === "Anda" ? "Ini Anda" : term ? `${capitalize(term)} Anda` : "Belum tersambung dengan Anda"}</span>
            </div>
          </div>
          {linked && (
            <p className="priv">
              <Icon name="sambung" />
              Dari pohon keluarga lain yang tersambung. Datanya tetap milik keluarga tersebut.
            </p>
          )}
          {living && !linked && (
            <p className="priv">
              <Icon name="lock" />
              Masih hidup: hanya terlihat lengkap oleh anggota keluarga ini.
            </p>
          )}
          {error && <p className="err" role="alert">{error}</p>}
          <dl className="facts">
            {fullName(p) !== displayName(p).replace(/^Almh?\. /, "") && (
              <>
                <dt>Nama lengkap</dt>
                <dd>{fullName(p)}</dd>
              </>
            )}
            <dt>Lahir</dt>
            <dd>
              {p.birthYear ?? "Belum diisi"}
              {p.birthPlace ? `, ${p.birthPlace}` : ""}
            </dd>
            {p.isDeceased ? (
              <>
                <dt>Wafat</dt>
                <dd>{p.deathYear ?? "Tahun belum diisi"}</dd>
                <dt>Makam</dt>
                <dd>{p.burialPlace ?? "Belum diisi"}</dd>
              </>
            ) : (
              !p.redacted && (
                <>
                  <dt>Domisili</dt>
                  <dd>{p.domicile ?? "Belum diisi"}</dd>
                </>
              )
            )}
            {parents.length > 0 && (
              <>
                <dt>Orang tua</dt>
                <dd>{names(parents)}</dd>
              </>
            )}
            {spouses.length > 0 && (
              <>
                <dt>Pasangan</dt>
                <dd>{names(spouses)}</dd>
              </>
            )}
            {kids.length > 0 && (
              <>
                <dt>Anak</dt>
                <dd>{names(kids)}</dd>
              </>
            )}
          </dl>

          {mode === "confirm" ? (
            <div className="stack">
              <p style={{ margin: 0, fontWeight: 700 }}>Hapus {displayName(p)} dari pohon?</p>
              <p className="mut" style={{ margin: 0 }}>Hubungan keluarganya ikut tersembunyi. Anda masih bisa mengurungkannya.</p>
              <button type="button" className="btn danger" onClick={remove}>Ya, hapus</button>
              <button type="button" className="btn ghost" onClick={() => setMode("view")}>Tidak jadi</button>
            </div>
          ) : (
            <div className="stack">
              <button
                type="button"
                className="btn"
                onClick={() => {
                  fam.setFocusId(openId);
                  close();
                  router.push("/pohon");
                }}
              >
                Lihat di pohon
              </button>
              {term !== "Anda" && (
                <button type="button" className="btn ghost" onClick={() => { close(); router.push(`/hubungan?dengan=${openId}`); }}>
                  Jelaskan hubungannya
                </button>
              )}
              {editable && (
                <>
                  <button type="button" className="btn ghost" onClick={() => { close(); router.push(`/tambah?untuk=${openId}`); }}>
                    Tambah keluarga {firstName(p)}
                  </button>
                  <div className="row2">
                    <button type="button" className="btn ghost" onClick={() => setMode("edit")}>Ubah data</button>
                    <button type="button" className="btn ghost" onClick={() => fileRef.current?.click()}>
                      <Icon name="camera" />
                      Foto
                    </button>
                  </div>
                  <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => choosePhoto(e.target.files?.[0])} />
                  <p className="mut" style={{ margin: 0 }}>
                    Foto hanya bisa dibuka oleh keluarga Anda dan keluarga yang sudah tersambung. Foto yang pernah dilihat keluarga
                    lain mungkin sudah tersimpan di perangkat mereka dan tidak bisa ditarik kembali.
                  </p>
                  {term !== "Anda" && (
                    <button type="button" className="btn danger" onClick={() => setMode("confirm")}>Hapus dari pohon</button>
                  )}
                </>
              )}
              <button type="button" className="btn ghost" onClick={close}>Tutup</button>
            </div>
          )}
        </>
      )}
    </dialog>
  );
}
