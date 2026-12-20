"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { FamilyIndex } from "@/domain/graph";
import type { VisiblePerson } from "@/domain/privacy";
import { relate } from "@/domain/relationship";
import type { FamilyView } from "@/server/family";

export interface ToastState {
  message: string;
  /** Returns a message when undoing failed, so the person is told instead of left guessing. */
  undo?: () => Promise<string | undefined> | undefined;
  /** A next step, e.g. "Lihat di pohon" after a link is approved. */
  action?: { label: string; href: string };
}

interface FamilyCtx {
  view: FamilyView;
  ix: FamilyIndex;
  selfId: string | null;
  person: (id: string) => VisiblePerson | undefined;
  isLinked: (id: string) => boolean;
  /** How `id` relates to the viewer, e.g. "sepupu". */
  termFor: (id: string) => string | null;
  openId: string | null;
  openPerson: (id: string | null) => void;
  toast: ToastState | null;
  showToast: (t: ToastState | null) => void;
  /** Person to centre the tree on when it next shows. */
  focusId: string | null;
  setFocusId: (id: string | null) => void;
}

const Ctx = createContext<FamilyCtx | null>(null);

export function FamilyProvider({ view, children }: { view: FamilyView; children: React.ReactNode }) {
  const ix = useMemo(
    () =>
      new FamilyIndex(
        {
          persons: new Map(view.persons.map((p) => [p.id, p])),
          parentLinks: view.parentLinks,
          unions: view.unions,
          sameAs: view.sameAs,
        },
        view.tree.treeId,
      ),
    [view],
  );
  const selfId = view.tree.selfPersonId ? ix.canon(view.tree.selfPersonId) : null;
  const [openId, setOpenId] = useState<string | null>(null);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [focusId, setFocusId] = useState<string | null>(null);

  const person = useCallback((id: string) => ix.person(id), [ix]);
  const isLinked = useCallback((id: string) => ix.person(id)?.treeId !== view.tree.treeId, [ix, view.tree.treeId]);
  const termFor = useCallback(
    (id: string) => {
      if (!selfId) return null;
      if (ix.canon(id) === selfId) return "Anda";
      return relate(ix, selfId, id)?.term ?? null;
    },
    [ix, selfId],
  );

  const value: FamilyCtx = {
    view,
    ix,
    selfId,
    person,
    isLinked,
    termFor,
    openId,
    openPerson: setOpenId,
    toast,
    showToast: setToast,
    focusId,
    setFocusId,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useFamily(): FamilyCtx {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFamily must be used inside FamilyProvider");
  return v;
}
