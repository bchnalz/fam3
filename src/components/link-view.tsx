"use client";

import { motion } from "motion/react";
import QRCode from "qrcode";
import { useEffect, useRef, useState } from "react";
import { decideLinkAction, lookupCodeAction, requestLinkAction, revokeLinkAction, rotateCodeAction } from "@/app/(app)/actions";
import type { VisiblePerson } from "@/domain/privacy";
import { displayName, lifeSpan } from "@/lib/people";
import { Avatar } from "./avatar";
import { useFamily } from "./family-context";
import { Icon } from "./icons";

type Lookup = {
  treeId: string;
  name: string;
  count: number;
  matches: { mine: VisiblePerson; theirs: VisiblePerson; score: number; reasons: string[] }[];
  theirPeople: VisiblePerson[];
};

/**
 * Family Code flow, like a game's friend code:
 * share your code → the other family enters it and picks the shared person →
 * you approve → both trees show connected, each keeping its own data.
 */
export function LinkView() {
  const fam = useFamily();
  const { view } = fam;
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="page">
      <div className="page-inner">
        {error && <p className="err" role="alert">{error}</p>}
        {view.incoming.length > 0 && (
          <div className="card" style={{ borderColor: "var(--link)" }}>
            <h2>Permintaan sambung masuk</h2>
            <p className="mut" style={{ margin: "0 0 4px" }}>
              Jika disetujui, keluarga peminta bisa melihat nama, foto, dan tahun lahir keluarga Anda. Alamat, tempat lahir, dan catatan
              tetap tersembunyi. Mereka tidak bisa mengubah pohon Anda, dan sambungan bisa diputus kapan saja.
            </p>
            {view.incoming.map((r) => (
              <IncomingRequest key={r.id} request={r} isOwner={view.tree.role === "owner"} onError={setError} />
            ))}
          </div>
        )}

        <MyCode code={view.tree.code} canRotate={view.tree.role === "owner"} onError={setError} />
        <EnterCode onError={setError} />

        {view.outgoing.length > 0 && (
          <div className="card">
            <h2>Menunggu persetujuan</h2>
            {view.outgoing.map((r) => (
              <div key={r.id} style={{ marginTop: 10 }}>
                <p className="mut" style={{ marginBottom: 6 }}>Ke {r.toTreeName}</p>
                <PairRow a={r.fromPerson} b={r.toPerson} score={r.score} />
                <ConfirmAction
                  label="Batalkan permintaan"
                  question={`Batalkan permintaan ke ${r.toTreeName}?`}
                  yes="Ya, batalkan"
                  danger
                  onConfirm={async () => {
                    const x = await revokeLinkAction(r.id);
                    if (!x.ok) return setError(x.error);
                    setError(null);
                    fam.showToast({ message: `Permintaan ke ${r.toTreeName} dibatalkan.` });
                  }}
                />
              </div>
            ))}
          </div>
        )}

        {view.linkedTrees.length > 0 && (
          <div className="card">
            <h2>Pohon yang tersambung</h2>
            <p className="mut">Data tiap keluarga tetap milik masing-masing. Memutus sambungan tidak menghapus apa pun.</p>
            {view.linkedTrees.map((t) => (
              <div key={t.linkId} className="stack" style={{ marginTop: 8 }}>
                <p style={{ margin: 0, fontWeight: 700 }}>{t.name}</p>
                <ConfirmAction
                  label="Putuskan sambungan"
                  question={`Putuskan sambungan dengan ${t.name}?`}
                  detail="Kedua keluarga tidak lagi saling melihat. Tidak ada data yang dihapus. Untuk menyambung lagi, perlu permintaan dan persetujuan baru."
                  yes="Ya, putuskan"
                  danger
                  onConfirm={async () => {
                    const x = await revokeLinkAction(t.linkId);
                    if (!x.ok) return setError(x.error);
                    setError(null);
                    fam.showToast({ message: `Sambungan dengan ${t.name} sudah diputus.` });
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function PairRow({ a, b, score }: { a: VisiblePerson; b: VisiblePerson; score: number | null }) {
  return (
    <div className="match">
      <Avatar person={a} />
      <span style={{ flex: 1 }}>
        <b>{displayName(a)}</b>
        <br />
        <small className="mut">sama dengan {displayName(b)} ({lifeSpan(b)})</small>
      </span>
      {score != null && <span className="score">{score}%</span>}
    </div>
  );
}

function MyCode({ code, canRotate, onError }: { code: string; canRotate: boolean; onError: (e: string | null) => void }) {
  const fam = useFamily();
  const [svg, setSvg] = useState("");
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    QRCode.toString(code, { type: "svg", margin: 0, errorCorrectionLevel: "M" }).then(setSvg, () => setSvg(""));
  }, [code]);
  const message = `Sambungkan pohon keluarga kita di fam3. Kode Keluarga saya: ${code}`;

  return (
    <div className="card">
      <h2>Kode Keluarga Anda</h2>
      <p className="mut">Bagikan ke keluarga lain agar pohon kalian bisa tersambung. Mereka tidak bisa mengubah pohon Anda.</p>
      {svg && (
        // biome-ignore lint/security/noDangerouslySetInnerHtml: SVG generated locally by the qrcode library from our own code string
        <div className="qr" role="img" aria-label={`Kode QR untuk ${code}`} dangerouslySetInnerHTML={{ __html: svg }} />
      )}
      <div className="code">{code}</div>
      <div className="row2">
        <button
          type="button"
          className="btn ghost"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(code);
              setCopied(true);
            } catch {
              onError("Tidak bisa menyalin otomatis. Tekan lama pada kode untuk menyalin.");
            }
          }}
        >
          <Icon name={copied ? "check" : "copy"} />
          {copied ? "Tersalin" : "Salin"}
        </button>
        <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noreferrer">
          <Icon name="send" />
          WhatsApp
        </a>
      </div>
      {canRotate && (
        <div style={{ marginTop: 10 }}>
          <ConfirmAction
            label="Ganti kode (kode lama tidak berlaku)"
            question="Ganti Kode Keluarga?"
            detail="Kode lama langsung tidak berlaku. Keluarga yang belum memakainya perlu kode yang baru. Sambungan yang sudah ada tetap tersambung."
            yes="Ya, ganti kode"
            onConfirm={async () => {
              const r = await rotateCodeAction();
              onError(r.ok ? null : r.error);
              if (r.ok) fam.showToast({ message: "Kode Keluarga sudah diganti. Bagikan kode yang baru." });
            }}
          />
        </div>
      )}
    </div>
  );
}

function EnterCode({ onError }: { onError: (e: string | null) => void }) {
  const fam = useFamily();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Lookup | null>(null);
  const [pick, setPick] = useState<{ mine: string; theirs: string; score: number | null } | null>(null);
  const [manualMine, setManualMine] = useState(fam.selfId ?? "");
  const [manualTheirs, setManualTheirs] = useState("");
  const [sent, setSent] = useState(false);

  async function find(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setSent(false);
    const r = await lookupCodeAction(code);
    setBusy(false);
    if (!r.ok) {
      setFound(null);
      return onError(r.error);
    }
    onError(null);
    setFound(r.data);
    const top = r.data.matches[0];
    setPick(top ? { mine: top.mine.id, theirs: top.theirs.id, score: top.score } : null);
  }

  async function send() {
    const chosen = pick ?? (manualMine && manualTheirs ? { mine: manualMine, theirs: manualTheirs, score: null } : null);
    if (!chosen) return onError("Pilih dulu orang yang sama di kedua pohon.");
    setBusy(true);
    const r = await requestLinkAction(chosen.mine, code, chosen.theirs);
    setBusy(false);
    if (!r.ok) return onError(r.error);
    onError(null);
    setSent(true);
    setFound(null);
    setCode("");
  }

  return (
    <div className="card">
      <h2>Punya kode dari keluarga lain?</h2>
      {sent && (
        <motion.p className="mut" initial={{ opacity: 0 }} animate={{ opacity: 1 }} role="status">
          Permintaan terkirim. Pohon tersambung setelah keluarga itu menekan Setujui.
        </motion.p>
      )}
      <form onSubmit={find} className="stack">
        <div>
          <label className="lb" htmlFor="code">Kode keluarga</label>
          <input className="in" id="code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="FAM-XXXX-XXX" autoComplete="off" autoCapitalize="characters" spellCheck={false} />
        </div>
        <button type="submit" className="btn" disabled={busy || code.trim().length < 7}>{busy ? "Mencari…" : "Cari keluarga"}</button>
      </form>

      {found && (
        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} style={{ marginTop: 16 }}>
          <h3>{found.name}</h3>
          <p className="mut">{found.count} orang. Siapa orang yang sama di kedua pohon?</p>
          {found.matches.map((m) => {
            const on = pick?.mine === m.mine.id && pick?.theirs === m.theirs.id;
            return (
              <button key={`${m.mine.id}-${m.theirs.id}`} type="button" className="match" aria-pressed={on} onClick={() => setPick({ mine: m.mine.id, theirs: m.theirs.id, score: m.score })}>
                <Avatar person={m.mine} />
                <span style={{ flex: 1 }}>
                  <b>{displayName(m.mine)}</b>
                  <br />
                  <small className="mut">Cocok: {m.reasons.join(", ")}</small>
                </span>
                <span className="score">{m.score}%</span>
              </button>
            );
          })}
          <details style={{ margin: "8px 0 12px" }} onToggle={(e) => (e.currentTarget.open ? setPick(null) : undefined)}>
            <summary style={{ minHeight: 48, display: "flex", alignItems: "center", fontWeight: 700, cursor: "pointer" }}>Pilih sendiri</summary>
            <div className="stack">
              <div>
                <label className="lb" htmlFor="mm">Di pohon saya</label>
                <select className="in" id="mm" value={manualMine} onChange={(e) => setManualMine(e.target.value)}>
                  {fam.ix.ids().filter((id) => !fam.isLinked(id)).map((id) => {
                    const p = fam.person(id);
                    return p ? <option key={id} value={id}>{displayName(p)}</option> : null;
                  })}
                </select>
              </div>
              <div>
                <label className="lb" htmlFor="mt">Di pohon {found.name}</label>
                <select className="in" id="mt" value={manualTheirs} onChange={(e) => setManualTheirs(e.target.value)}>
                  <option value="">Pilih orang</option>
                  {found.theirPeople.map((p) => <option key={p.id} value={p.id}>{displayName(p)} ({lifeSpan(p)})</option>)}
                </select>
              </div>
            </div>
          </details>
          <p className="mut" style={{ margin: "0 0 12px" }}>
            Orang yang masih hidup baru terlihat setelah keluarga itu setuju. Tidak menemukan orangnya? Minta mereka memasukkan
            Kode Keluarga Anda, karena mereka lebih mengenal pohonnya sendiri.
          </p>
          <p className="priv" style={{ margin: "0 0 12px" }}>
            <Icon name="lock" />
            <span>
              Jika {found.name} setuju, mereka bisa melihat nama, foto, dan tahun lahir semua anggota keluarga Anda yang masih hidup, dan
              Anda bisa melihat milik mereka. Alamat, tempat lahir, dan catatan tetap tersembunyi. Sambungan bisa diputus kapan saja.
            </span>
          </p>
          <button type="button" className="btn link" onClick={send} disabled={busy}>Kirim permintaan sambung</button>
        </motion.div>
      )}
    </div>
  );
}

type Incoming = ReturnType<typeof useFamily>["view"]["incoming"][number];

/** One incoming request: approve or reject, each confirmed first, with a clear result. */
function IncomingRequest({ request: r, isOwner, onError }: { request: Incoming; isOwner: boolean; onError: (e: string | null) => void }) {
  const fam = useFamily();
  async function decide(approve: boolean) {
    const x = await decideLinkAction(r.id, approve);
    if (!x.ok) return onError(x.error);
    onError(null);
    fam.showToast(
      approve
        ? {
            message: `Pohon Anda sudah tersambung dengan ${r.fromTreeName}.`,
            action: { label: "Lihat di pohon", href: "/pohon" },
            undo: async () => {
              const u = await revokeLinkAction(r.id);
              return u.ok ? undefined : u.error;
            },
          }
        : { message: `Permintaan dari ${r.fromTreeName} ditolak.` },
    );
  }
  return (
    <div style={{ marginTop: 12 }}>
      <p className="mut" style={{ marginBottom: 8 }}>
        <b>{r.fromTreeName}</b> bilang orang ini sama dengan orang di pohon Anda:
      </p>
      <PairRow a={r.toPerson} b={r.fromPerson} score={r.score} />
      {(r.score ?? 0) < 60 && (
        <p className="err" style={{ margin: "0 0 8px" }}>
          Data kedua orang ini kurang cocok. Setujui hanya jika Anda yakin mengenal keluarga ini.
        </p>
      )}
      {isOwner ? (
        <div className="row2">
          <ConfirmAction
            label="Setujui"
            className="btn link"
            question={`Sambungkan pohon dengan ${r.fromTreeName}?`}
            detail="Mereka akan melihat nama, foto, dan tahun lahir anggota keluarga Anda yang masih hidup."
            yes="Ya, sambungkan"
            onConfirm={() => decide(true)}
            wide
          />
          <ConfirmAction
            label="Tolak"
            question={`Tolak permintaan dari ${r.fromTreeName}?`}
            yes="Ya, tolak"
            danger
            onConfirm={() => decide(false)}
            wide
          />
        </div>
      ) : (
        <p className="mut" style={{ margin: 0 }}>
          Hanya pemilik pohon yang bisa menyetujui atau menolak permintaan ini.
        </p>
      )}
    </div>
  );
}

/**
 * A button whose action is confirmed in place before it runs: the question, a short
 * consequence, and "Ya" / "Batal". Used for decisions that affect another family.
 */
function ConfirmAction({
  label,
  question,
  detail,
  yes,
  danger,
  className = "btn ghost",
  wide,
  onConfirm,
}: {
  label: string;
  question: string;
  detail?: string;
  yes: string;
  danger?: boolean;
  className?: string;
  /** Spread the open confirmation across a .row2 grid instead of one cell. */
  wide?: boolean;
  onConfirm: () => Promise<unknown>;
}) {
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const yesRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);
  useEffect(() => {
    if (asking) yesRef.current?.focus();
    else if (wasAsking.current) triggerRef.current?.focus();
    wasAsking.current = asking;
  }, [asking]);

  if (!asking) {
    return (
      <button ref={triggerRef} type="button" className={className} onClick={() => setAsking(true)}>
        {label}
      </button>
    );
  }
  return (
    <fieldset className="confirm" style={wide ? { gridColumn: "1 / -1" } : undefined}>
      <legend className="confirm-q">{question}</legend>
      {detail && <p className="mut">{detail}</p>}
      <div className="row2">
        <button
          ref={yesRef}
          type="button"
          className={danger ? "btn danger" : "btn link"}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await onConfirm();
            } finally {
              setBusy(false);
              setAsking(false);
            }
          }}
        >
          {busy ? "Sebentar…" : yes}
        </button>
        <button type="button" className="btn ghost" disabled={busy} onClick={() => setAsking(false)}>
          Batal
        </button>
      </div>
    </fieldset>
  );
}
