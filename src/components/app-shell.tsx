"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icon, type IconName } from "./icons";
import { PersonDialog } from "./person-dialog";
import { PullToRefresh } from "./pwa/pull-to-refresh";
import { usePwa } from "./pwa/pwa-context";
import { PwaNotices } from "./pwa/pwa-notices";
import { setTextSize, TEXT_SIZES, useTextSize } from "./text-size";
import { Toast } from "./toast";

const TABS: { href: string; label: string; title: string; icon: IconName }[] = [
  { href: "/pohon", label: "Pohon", title: "Pohon keluarga", icon: "pohon" },
  { href: "/daftar", label: "Daftar", title: "Daftar keluarga", icon: "daftar" },
  { href: "/tambah", label: "Tambah", title: "Tambah anggota", icon: "tambah" },
  { href: "/sambung", label: "Sambung", title: "Sambungkan pohon", icon: "sambung" },
  { href: "/hubungan", label: "Hubungan", title: "Cek hubungan", icon: "hubungan" },
];

export function AppShell({ children, viewerName }: { children: React.ReactNode; viewerName: string }) {
  const path = usePathname();
  const router = useRouter();
  const tab = TABS.find((t) => path.startsWith(t.href)) ?? TABS[0];
  const fs = useTextSize();
  const shellRef = useRef<HTMLDivElement>(null);
  const { setShellActive } = usePwa();

  useEffect(() => {
    setShellActive(true);
    return () => setShellActive(false);
  }, [setShellActive]);

  function cycleSize() {
    const i = TEXT_SIZES.indexOf(fs as (typeof TEXT_SIZES)[number]);
    setTextSize(TEXT_SIZES[(i + 1) % TEXT_SIZES.length] ?? TEXT_SIZES[0]);
  }

  return (
    <div className="shell" ref={shellRef}>
      <header className="top">
        {tab?.href !== "/pohon" && (
          <button type="button" className="pill" onClick={() => router.push("/pohon")}>
            <Icon name="back" width={2.4} />
            Kembali
          </button>
        )}
        <h1>{tab?.title}</h1>
        <button type="button" className="pill" onClick={cycleSize} aria-label={`Ukuran teks ${fs}, ketuk untuk mengubah`} title={`Masuk sebagai ${viewerName}`}>
          Aa {fs}
        </button>
      </header>
      <main className="main">
        {children}
        <PullToRefresh areaRef={shellRef} />
        <PwaNotices inShell />
      </main>
      <nav className="nav" aria-label="Menu utama">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} aria-current={t === tab ? "page" : undefined} className={t.icon === "tambah" ? "add" : undefined}>
            <span className="ic">
              <Icon name={t.icon} />
            </span>
            {t.label}
          </Link>
        ))}
      </nav>
      <PersonDialog />
      <Toast />
    </div>
  );
}
