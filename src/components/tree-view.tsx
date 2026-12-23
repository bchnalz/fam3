"use client";

import { motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { layoutTree, SPOUSE_GAP, type TreeLayout } from "@/domain/layout";
import { displayName } from "@/lib/people";
import { Avatar } from "./avatar";
import { useFamily } from "./family-context";
import { Icon } from "./icons";
import { useTextScale } from "./text-size";

// Card grid at the default 18px text size. Cards are sized in rem (see .pc in globals.css),
// so the grid is scaled by the reader's text size to keep cards from overlapping.
const BASE_CARD_W = 204;
const BASE_CARD_H = 90;
const BASE_ROW_H = 180;
const MIN_K = 0.4;
const MAX_K = 1.8;
const ease = [0.2, 0.8, 0.2, 1] as const;

/**
 * Interactive family tree.
 * - Tap a card: it expands to show birth year and city; rows below slide down.
 * - Tap another card: the first one closes. Tap the open card again: full details.
 * - Drag to pan, pinch (or ctrl + wheel) to zoom; buttons do the same for anyone
 *   who prefers not to use gestures.
 */
export function TreeView() {
  const fam = useFamily();
  const { ix, selfId, view } = fam;
  const focus = fam.focusId ?? selfId ?? ix.ids()[0] ?? null;
  const scale = useTextScale();
  const CARD_W = BASE_CARD_W * scale;
  const CARD_H = BASE_CARD_H * scale;
  const ROW_H = BASE_ROW_H * scale;
  const reduceMotion = useReducedMotion();
  const layout: TreeLayout | null = useMemo(() => (selfId ? layoutTree(ix, selfId) : null), [ix, selfId]);
  const at = useMemo(() => new Map(layout?.nodes.map((n) => [n.id, n]) ?? []), [layout]);

  const [sel, setSel] = useState<string | null>(null);
  const [exp, setExp] = useState(0);
  const [panOpen, setPanOpen] = useState(false);
  const selGen = sel ? (at.get(sel)?.gen ?? null) : null;

  const px = (id: string) => (at.get(id)?.x ?? 0) * CARD_W;
  const py = (id: string) => {
    const g = at.get(id)?.gen ?? 0;
    return g * ROW_H + (selGen != null && g > selGen ? exp : 0);
  };

  // ---- pan & pinch ----
  const canvas = useRef<HTMLDivElement>(null);
  const world = useRef<HTMLDivElement>(null);
  const v = useRef({ x: 0, y: 0, k: 0.95 });
  const moved = useRef(false);
  const apply = useCallback((animate = false) => {
    const w = world.current;
    if (!w) return;
    w.style.transition = animate ? "transform .35s cubic-bezier(.2,.8,.2,1)" : "none";
    w.style.transform = `translate(${v.current.x}px, ${v.current.y}px) scale(${v.current.k})`;
  }, []);

  // biome-ignore lint/correctness/useExhaustiveDependencies: px/py read the latest layout via `at`
  const centerOn = useCallback(
    (id: string, animate = true): boolean => {
      const c = canvas.current;
      if (!c || !at.has(id)) return false;
      const k = v.current.k;
      v.current.x = c.clientWidth / 2 - (px(id) + CARD_W / 2) * k;
      v.current.y = c.clientHeight / 2 - (py(id) + CARD_H / 2) * k;
      apply(animate);
      return true;
    },
    [at, apply, CARD_W, CARD_H],
  );

  /** Move the view by a share of the visible area: the button and arrow-key alternative to dragging. */
  const panBy = (dx: number, dy: number) => {
    const c = canvas.current;
    if (!c) return;
    v.current.x -= dx * c.clientWidth * 0.35;
    v.current.y -= dy * c.clientHeight * 0.35;
    apply(true);
  };

  const zoomBy = (f: number) => {
    const c = canvas.current;
    if (!c) return;
    const k = Math.min(MAX_K, Math.max(MIN_K, v.current.k * f));
    const mx = c.clientWidth / 2;
    const my = c.clientHeight / 2;
    v.current.x = mx - ((mx - v.current.x) * k) / v.current.k;
    v.current.y = my - ((my - v.current.y) * k) / v.current.k;
    v.current.k = k;
    apply(true);
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: run once per focus target, text size and layout
  useEffect(() => {
    if (!focus) return;
    // A person added a moment ago may not be in the refreshed family yet: keep the request until they are.
    if (centerOn(focus, false) || !fam.focusId) fam.setFocusId(null);
    // On first show, when the requested focus changes or arrives, and when the text size (card grid) changes.
  }, [focus, scale, at]);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const pts = new Map<number, { x: number; y: number }>();
    let pan: { x: number; y: number; vx: number; vy: number } | null = null;
    let pinch: { d: number; k: number; wx: number; wy: number } | null = null;
    const rel = (e: PointerEvent) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    const startPan = () => {
      const [q] = pts.values();
      if (q) pan = { x: q.x, y: q.y, vx: v.current.x, vy: v.current.y };
    };
    const startPinch = () => {
      const [a, b] = [...pts.values()];
      if (!a || !b) return;
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, k: v.current.k, wx: (m.x - v.current.x) / v.current.k, wy: (m.y - v.current.y) / v.current.k };
      pan = null;
      moved.current = true;
    };
    const down = (e: PointerEvent) => {
      pts.set(e.pointerId, rel(e));
      if (pts.size === 1) {
        moved.current = false;
        startPan();
      } else if (pts.size === 2) startPinch();
    };
    const move = (e: PointerEvent) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, rel(e));
      if (pts.size >= 2 && pinch) {
        const [a, b] = [...pts.values()];
        if (!a || !b) return;
        const k = Math.min(MAX_K, Math.max(MIN_K, (pinch.k * Math.hypot(a.x - b.x, a.y - b.y)) / pinch.d));
        const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        v.current = { k, x: m.x - pinch.wx * k, y: m.y - pinch.wy * k };
        apply();
        return;
      }
      const q = pts.get(e.pointerId);
      if (!pan || !q) return;
      const dx = q.x - pan.x;
      const dy = q.y - pan.y;
      if (Math.abs(dx) + Math.abs(dy) > 6) moved.current = true;
      if (moved.current) {
        v.current.x = pan.vx + dx;
        v.current.y = pan.vy + dy;
        apply();
      }
    };
    const up = (e: PointerEvent) => {
      pts.delete(e.pointerId);
      if (pts.size === 1) {
        pinch = null;
        startPan();
      } else if (pts.size === 0) {
        pan = null;
        pinch = null;
        setTimeout(() => {
          moved.current = false;
        }, 0);
      }
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = c.getBoundingClientRect();
      const mx = e.clientX - r.left;
      const my = e.clientY - r.top;
      const k = Math.min(MAX_K, Math.max(MIN_K, v.current.k * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
      v.current = { k, x: mx - ((mx - v.current.x) * k) / v.current.k, y: my - ((my - v.current.y) * k) / v.current.k };
      apply();
    };
    c.addEventListener("pointerdown", down);
    c.addEventListener("pointermove", move);
    c.addEventListener("pointerup", up);
    c.addEventListener("pointercancel", up);
    c.addEventListener("pointerleave", up);
    c.addEventListener("wheel", wheel, { passive: false });
    return () => {
      c.removeEventListener("pointerdown", down);
      c.removeEventListener("pointermove", move);
      c.removeEventListener("pointerup", up);
      c.removeEventListener("pointercancel", up);
      c.removeEventListener("pointerleave", up);
      c.removeEventListener("wheel", wheel);
    };
  }, [apply]);

  // Measure the expanded card's extra height so the rows below move by exactly that much,
  // and nudge the view up if the open card would end under the zoom buttons.
  const openInner = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    setExp(sel && openInner.current ? openInner.current.offsetHeight + 12 : 0);
  }, [sel]);
  useEffect(() => {
    if (!sel) return;
    const t = setTimeout(() => {
      const c = canvas.current?.getBoundingClientRect();
      const card = document.querySelector(`[data-card="${sel}"]`)?.getBoundingClientRect();
      if (!c || !card) return;
      const limit = c.bottom - 80;
      if (card.bottom > limit) {
        v.current.y -= card.bottom - limit;
        apply(true);
      }
    }, 320);
    return () => clearTimeout(t);
  }, [sel, apply]);

  if (!layout || !selfId) {
    return (
      <div className="page">
        <p className="mut">Pohon belum punya orang. Mulai dari menu Tambah.</p>
      </div>
    );
  }

  const tap = (id: string) => {
    if (moved.current) return;
    if (sel === id) fam.openPerson(id);
    else setSel(id);
  };

  // Motion's reducedMotion="user" only stops transforms; top/height/path animations are stopped here.
  const transition = reduceMotion ? { duration: 0 } : { duration: 0.28, ease };
  const edges: { key: string; d: string; linked: boolean }[] = [];
  for (const [a, b] of layout.couples) {
    const [l, r] = px(a) < px(b) ? [a, b] : [b, a];
    edges.push({ key: `c-${a}-${b}`, d: `M${px(l) + CARD_W} ${py(l) + CARD_H / 2} H${px(r)}`, linked: fam.isLinked(a) || fam.isLinked(b) });
  }
  for (const f of layout.families) {
    const mx = f.parents.reduce((s, p) => s + px(p) + CARD_W / 2, 0) / f.parents.length;
    const top = Math.max(...f.parents.map((p) => py(p))) + CARD_H / 2;
    const xs = f.children.map((c) => px(c) + CARD_W / 2);
    const childTop = Math.min(...f.children.map((c) => py(c)));
    const mid = childTop - 26;
    const lo = Math.min(mx, ...xs);
    const hi = Math.max(mx, ...xs);
    const drops = xs.map((x) => `M${x} ${mid} V${mid + 26}`).join(" ");
    edges.push({
      key: `f-${f.parents.join("+")}`,
      d: `M${mx} ${top} V${mid} M${lo} ${mid} H${hi} ${drops}`,
      linked: f.parents.some((p) => fam.isLinked(p)) || f.children.some((c) => fam.isLinked(c)),
    });
  }

  const showLinkHint = view.linkedTrees.length === 0 && view.incoming.length === 0;
  const ghosts = starterCards();

  /**
   * While a tree is young, empty slots next to "you" invite the next step: dashed
   * "+ Tambah orang tua" / "+ Tambah pasangan" cards that open the wizard with the
   * relation already chosen. They vanish once filled, or once the tree has grown.
   */
  function starterCards() {
    if (!selfId || !layout || view.tree.role === "viewer") return [];
    const ownCount = ix.ids().filter((id) => !fam.isLinked(id)).length;
    if (ownCount >= 6) return [];
    const self = at.get(selfId);
    if (!self) return [];
    const taken = (gen: number, x: number) => layout.nodes.some((n) => n.gen === gen && Math.abs(n.x - x) < 1 + SPOUSE_GAP / 2);
    const out: { key: string; x: number; gen: number; label: string; href: string }[] = [];
    const parents = ix.parents(selfId).filter((p) => !fam.isLinked(p));
    const parentSlot =
      parents.length === 0 ? { x: self.x, gen: self.gen - 1 } : parents.length === 1 ? { x: (at.get(parents[0] as string)?.x ?? self.x) + 1 + SPOUSE_GAP, gen: self.gen - 1 } : null;
    if (parentSlot && !taken(parentSlot.gen, parentSlot.x))
      out.push({ key: "parent", ...parentSlot, label: "Tambah orang tua", href: `/tambah?untuk=${selfId}&hubungan=parent` });
    const spouseSlot = { x: self.x + 1 + SPOUSE_GAP, gen: self.gen };
    if (ix.spouses(selfId).length === 0 && !taken(spouseSlot.gen, spouseSlot.x))
      out.push({ key: "spouse", ...spouseSlot, label: "Tambah pasangan", href: `/tambah?untuk=${selfId}&hubungan=spouse` });
    return out;
  }
  return (
    <>
      {/* biome-ignore lint/a11y/noStaticElementInteractions: background tap only clears selection; cards are buttons and Escape works */}
      <div
        className="canvas"
        ref={canvas}
        onClick={(e) => {
          if (!moved.current && e.target === e.currentTarget) setSel(null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") return setSel(null);
          const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
          if (step) {
            e.preventDefault();
            panBy(step[0] ?? 0, step[1] ?? 0);
          }
        }}
        role="presentation"
      >
        <div className="world" ref={world}>
          <svg width={(layout.width + 1) * CARD_W} height={(layout.generations + 1) * ROW_H + exp} aria-hidden="true">
            {edges.map((e) => (
              <motion.path key={e.key} className={`edge${e.linked ? " lk" : ""}`} initial={false} animate={{ d: e.d }} transition={transition} />
            ))}
          </svg>
          {layout.nodes.map((n) => {
            const p = fam.person(n.id);
            if (!p) return null;
            const open = sel === n.id;
            const linked = fam.isLinked(n.id);
            const cls = ["pc", open && "open", n.id === selfId && "me", p.isDeceased && "dead", linked && "lk"].filter(Boolean).join(" ");
            return (
              <motion.button
                key={n.id}
                type="button"
                data-card={n.id}
                className={cls}
                style={{ left: n.x * CARD_W }}
                initial={false}
                animate={{ top: py(n.id) }}
                transition={transition}
                aria-expanded={open}
                aria-label={`${displayName(p)}${open ? ", ketuk lagi untuk info lengkap" : ""}`}
                onClick={() => tap(n.id)}
                onFocus={(e) => {
                  // Keyboard users: bring a card that Tab moved to into view.
                  if (!e.currentTarget.matches(":focus-visible")) return;
                  const c = canvas.current?.getBoundingClientRect();
                  const r = e.currentTarget.getBoundingClientRect();
                  if (c && (r.left < c.left || r.right > c.right || r.top < c.top || r.bottom > c.bottom - 72)) centerOn(n.id);
                }}
              >
                <Avatar person={p} linked={linked} />
                <b>{displayName(p)}</b>
                <motion.div className="more" initial={false} animate={{ height: open ? "auto" : 0 }} transition={transition}>
                  <div ref={open ? openInner : undefined}>
                    {p.isDeceased ? (
                      <>
                        <span>
                          {p.birthYear ?? "?"} – {p.deathYear ?? "?"}
                        </span>
                        <span>Dimakamkan di {p.burialPlace ?? "(belum diisi)"}</span>
                      </>
                    ) : (
                      <>
                        <span>Lahir {p.birthYear ?? "(belum diisi)"}</span>
                        {!p.redacted && <span>Tinggal di {p.domicile ?? "(belum diisi)"}</span>}
                      </>
                    )}
                    <em>Ketuk lagi untuk info lengkap</em>
                  </div>
                </motion.div>
              </motion.button>
            );
          })}
          {ghosts.map((g) => (
            <Link
              key={g.key}
              href={g.href}
              className="pc ghost"
              onClick={(e) => moved.current && e.preventDefault()}
              style={{ left: g.x * CARD_W, top: g.gen * ROW_H + (selGen != null && g.gen > selGen ? exp : 0) }}
            >
              <span className="av" aria-hidden="true">
                <Icon name="tambah" width={2.6} />
              </span>
              <b>{g.label}</b>
            </Link>
          ))}
        </div>
      </div>
      {view.incoming.length > 0 ? (
        <div className="banner">
          <span>Ada {view.incoming.length} permintaan sambung.</span>
          <Link className="pill" href="/sambung">Lihat</Link>
        </div>
      ) : (
        showLinkHint && <LinkHint />
      )}
      <div className="tools">
        {panOpen && (
          <fieldset className="pad">
            <legend className="sr-only">Geser pohon</legend>
            <button type="button" className="pill" onClick={() => panBy(0, -1)}>↑ Atas</button>
            <button type="button" className="pill" onClick={() => panBy(-1, 0)}>← Kiri</button>
            <button type="button" className="pill" onClick={() => panBy(1, 0)}>Kanan →</button>
            <button type="button" className="pill" onClick={() => panBy(0, 1)}>↓ Bawah</button>
          </fieldset>
        )}
        <button type="button" className="pill" onClick={() => zoomBy(1 / 1.2)}>− Kecil</button>
        <button type="button" className="pill" onClick={() => { setSel(null); centerOn(selfId); }}>Ke saya</button>
        <button type="button" className="pill" onClick={() => zoomBy(1.2)}>+ Besar</button>
        <button type="button" className="pill" aria-expanded={panOpen} onClick={() => setPanOpen((o) => !o)}>
          {panOpen ? "Selesai" : "Geser"}
        </button>
      </div>
    </>
  );
}

function LinkHint() {
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    try {
      setHidden(localStorage.getItem("fam3:hide-link-hint") === "1");
    } catch {
      setHidden(false);
    }
  }, []);
  if (hidden) return null;
  return (
    <div className="banner">
      <span>Keluarga lain punya pohon sendiri?</span>
      <Link className="pill" href="/sambung">Sambungkan</Link>
      <button
        type="button"
        className="pill"
        onClick={() => {
          setHidden(true);
          try {
            localStorage.setItem("fam3:hide-link-hint", "1");
          } catch {}
        }}
      >
        Nanti
      </button>
    </div>
  );
}
