import type { Metadata } from "next";
import { demoAuthEnabled, neonAuthEnabled } from "@/lib/auth/config";
import { DEMO_USERS } from "@/lib/db/seed";
import { demoSignIn } from "./actions";
import { EmailOtpForm } from "./email-otp-form";

export const metadata: Metadata = { title: "Masuk" };

export default function SignInPage() {
  return (
    <main className="landing">
      <div className="box">
        <h1>Masuk ke fam3</h1>
        <p>Tidak perlu kata sandi. Kami kirim kode 6 angka ke email Anda.</p>
        <div className="panel">
          {neonAuthEnabled && <EmailOtpForm />}
          {demoAuthEnabled && (
            <form action={demoSignIn} className="stack">
              <p className="mut" style={{ margin: 0 }}>
                Mode pengembangan: masuk sebagai anggota keluarga contoh.
              </p>
              <button type="submit" className="btn" name="user" value={DEMO_USERS.andi.id}>
                Masuk sebagai {DEMO_USERS.andi.name}
              </button>
              <button type="submit" className="btn ghost" name="user" value={DEMO_USERS.sari.id}>
                Masuk sebagai {DEMO_USERS.sari.name}
              </button>
              <button type="submit" className="btn ghost" name="user" value={DEMO_USERS.rudi.id}>
                Masuk sebagai {DEMO_USERS.rudi.name} (pengguna baru)
              </button>
            </form>
          )}
          {!neonAuthEnabled && !demoAuthEnabled && <p className="err">Login belum dikonfigurasi. Hubungi pengelola aplikasi.</p>}
        </div>
      </div>
    </main>
  );
}
