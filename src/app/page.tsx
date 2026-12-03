import Link from "next/link";

export default function Home() {
  return (
    <main className="landing">
      <div className="box">
        <h1>Satu pohon keluarga untuk semua umur</h1>
        <p>
          Catat keluarga besar Anda, dari kakek-nenek sampai cucu. Sambungkan dengan pohon keluarga lain lewat Kode Keluarga, tanpa data
          saling timpa.
        </p>
        <div className="panel stack">
          <Link className="btn" href="/masuk">
            Masuk atau daftar
          </Link>
          <p className="mut" style={{ margin: 0 }}>
            Data orang yang masih hidup hanya terlihat oleh keluarga sendiri.
          </p>
        </div>
      </div>
    </main>
  );
}
