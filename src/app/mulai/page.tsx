import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { requireViewer } from "@/lib/auth/session";
import { getMembership } from "@/server/family";
import { StartForm } from "./start-form";

export const metadata: Metadata = { title: "Mulai pohon keluarga" };

export default function StartPage() {
  return (
    <main className="landing">
      <div className="box">
        <h1>Mulai dari Anda</h1>
        <p>Pohon keluarga dimulai dari diri Anda. Setelah itu, tambahkan orang tua, pasangan dan anak satu per satu.</p>
        <div className="panel">
          <Suspense fallback={<p className="mut">Memuat…</p>}>
            <Gate />
          </Suspense>
        </div>
      </div>
    </main>
  );
}

async function Gate() {
  await connection();
  const viewer = await requireViewer();
  if (await getMembership(viewer.id)) redirect("/pohon");
  return <StartForm suggestedName={viewer.name} />;
}
