import type { Metadata } from "next";
import { RetryButton } from "./retry-button";

export const metadata: Metadata = { title: "Tidak ada koneksi" };

/** Shown by the service worker when a page cannot load. Static: no family data. */
export default function OfflinePage() {
  return (
    <main className="landing">
      <div className="box">
        <h1>Tidak ada koneksi internet</h1>
        <p>Pohon keluarga perlu internet agar data selalu terbaru dan tetap privat. Periksa sinyal atau Wi-Fi Anda.</p>
        <div className="panel">
          <RetryButton />
        </div>
      </div>
    </main>
  );
}
