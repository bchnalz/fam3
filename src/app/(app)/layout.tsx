import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import { FamilyProvider } from "@/components/family-context";
import { neonAuthEnabled } from "@/lib/auth/config";
import { requireViewer } from "@/lib/auth/session";
import { loadFamilyView } from "@/server/family";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<ShellSkeleton />}>
      <FamilyLoader>{children}</FamilyLoader>
    </Suspense>
  );
}

async function FamilyLoader({ children }: { children: React.ReactNode }) {
  // Per-request data (clock, private family rows): never prerender or runtime-prefetch it.
  await connection();
  const viewer = await requireViewer();
  const view = await loadFamilyView(viewer.id);
  if (!view) redirect("/mulai");
  return (
    <FamilyProvider view={view}>
      <AppShell viewerName={viewer.name} viewerEmail={viewer.email} authMode={neonAuthEnabled ? "neon" : "demo"}>{children}</AppShell>
    </FamilyProvider>
  );
}

function ShellSkeleton() {
  return (
    <div className="shell" aria-busy="true">
      <header className="top">
        <h1>fam3</h1>
      </header>
      <main className="main">
        <p className="mut" style={{ padding: 16 }}>
          Memuat pohon keluarga…
        </p>
      </main>
    </div>
  );
}
