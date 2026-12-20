import AxeBuilder from "@axe-core/playwright";
import { type Browser, expect, type Page, test } from "@playwright/test";

async function signIn(browser: Browser, who: "Andi" | "Sari" | "Rudi"): Promise<Page> {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/masuk");
  await page.getByRole("button", { name: new RegExp(`Masuk sebagai ${who}`) }).click();
  await page.waitForURL(who === "Rudi" ? "**/mulai" : "**/pohon");
  return page;
}

test.describe.configure({ mode: "serial" });

test("pengguna baru membuat pohon lewat wizard satu pertanyaan per layar", async ({ browser }) => {
  const page = await signIn(browser, "Rudi");
  await expect(page.getByLabel("Nama depan")).toHaveValue("Rudi");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await expect(page.locator(".err")).toContainText("laki-laki atau perempuan");
  await page.getByRole("button", { name: "Laki-laki" }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByLabel("Tahun lahir").fill("1990");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Buat pohon saya" }).click();
  await page.waitForURL("**/pohon");
  await expect(page.locator(".pc.me")).toContainText("Rudi");

  // A new tree is not a dead end: empty slots invite the next relative.
  await expect(page.getByRole("link", { name: "Tambah pasangan" })).toBeVisible();
  await page.getByRole("link", { name: "Tambah orang tua" }).click();
  await page.waitForURL("**/tambah?**");
  await expect(page.getByRole("heading", { name: "Siapa namanya?" })).toBeVisible();
  await page.getByLabel("Nama depan").fill("Hartono");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Laki-laki" }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: /Tidak tahu/ }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: /Ya, masih hidup/ }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Simpan ke pohon" }).click();
  await page.waitForURL("**/pohon");

  // The tree centres on the new person, and the zoom buttons move above the Undo message.
  const card = page.locator(".pc", { hasText: "Hartono" }).filter({ hasNotText: "Rudi" });
  await expect(card).toBeInViewport({ ratio: 1 });
  const toast = await page.locator(".toast").boundingBox();
  const tools = await page.locator(".tools").boundingBox();
  if (!toast || !tools) throw new Error("toast or zoom buttons missing");
  expect(tools.y + tools.height).toBeLessThanOrEqual(toast.y);
});

test("tambah anak lewat wizard, lalu hapus dan urungkan", async ({ browser }) => {
  const page = await signIn(browser, "Andi");
  await page.goto("/tambah");
  await page.getByRole("button", { name: /^Anak/ }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByLabel("Nama depan").fill("Laras");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Perempuan" }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByLabel("Tahun lahir").fill("2019");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: /Ya, masih hidup/ }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Simpan ke pohon" }).click();
  await page.waitForURL("**/pohon");
  await expect(page.getByRole("button", { name: "Urungkan" })).toBeVisible();
  await expect(page.locator(".pc", { hasText: "Laras" })).toBeVisible();

  await page.goto("/daftar");
  await page.getByText("Laras", { exact: false }).first().click();
  const dialog = page.locator("dialog[open]");
  await dialog.getByRole("button", { name: "Hapus dari pohon" }).click();
  await dialog.getByRole("button", { name: "Ya, hapus" }).click();
  await expect(page.getByRole("button", { name: "Urungkan" })).toBeVisible();
  await expect(page.locator(".page").getByText("Laras")).toHaveCount(0);
  await page.getByRole("button", { name: "Urungkan" }).click();
  await expect(page.locator(".page").getByText("Laras").first()).toBeVisible();
});

/** A tiny real JPEG, so the browser can decode and resize it like a camera photo. */
const JPEG = Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAA0JCgsKCA0LCgsODg0PEyAVExISEyccHhcgLikxMC4pLSwzOko+MzZGNywtQFdBRkxOUlNSMj5aYVpQYEpRUk//2wBDAQ4ODhMREyYVFSZPNS01T09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT09PT0//wAARCAAQABADASIAAhEBAxEB/8QAHwAAAQUBAQEBAQEAAAAAAAAAAAECAwQFBgcICQoL/8QAtRAAAgEDAwIEAwUFBAQAAAF9AQIDAAQRBRIhMUEGE1FhByJxFDKBkaEII0KxwRVS0fAkM2JyggkKFhcYGRolJicoKSo0NTY3ODk6Q0RFRkdISUpTVFVWV1hZWmNkZWZnaGlqc3R1dnd4eXqDhIWGh4iJipKTlJWWl5iZmqKjpKWmp6ipqrKztLW2t7i5usLDxMXGx8jJytLT1NXW19jZ2uHi4+Tl5ufo6erx8vP09fb3+Pn6/8QAHwEAAwEBAQEBAQEBAQAAAAAAAAECAwQFBgcICQoL/8QAtREAAgECBAQDBAcFBAQAAQJ3AAECAxEEBSExBhJBUQdhcRMiMoEIFEKRobHBCSMzUvAVYnLRChYkNOEl8RcYGRomJygpKjU2Nzg5OkNERUZHSElKU1RVVldYWVpjZGVmZ2hpanN0dXZ3eHl6goOEhYaHiImKkpOUlZaXmJmaoqOkpaanqKmqsrO0tba3uLm6wsPExcbHyMnK0tPU1dbX2Nna4uPk5ebn6Onq8vP09fb3+Pn6/9oADAMBAAIRAxEAPwCSiiivBPbP/9k=", "base64");

test("foto hanya bisa dibuka lewat route yang mengecek akses", async ({ browser }) => {
  const andi = await signIn(browser, "Andi");
  await andi.goto("/daftar");
  await andi.getByText("Laras", { exact: false }).first().click();
  const dialog = andi.locator("dialog[open]");
  await expect(dialog.getByText(/tidak bisa ditarik kembali/)).toBeVisible();
  await dialog.locator('input[type="file"]').setInputFiles({ name: "laras.jpg", mimeType: "image/jpeg", buffer: JPEG });
  const img = dialog.locator(".av img").first();
  await expect(img).toHaveAttribute("src", /^\/api\/photo\/[0-9a-f-]+\?v=/);
  const src = (await img.getAttribute("src")) ?? "";

  const own = await andi.request.get(src);
  expect(own.status()).toBe(200);
  expect(own.headers()["content-type"]).toMatch(/^image\//);
  expect(own.headers()["cache-control"]).toContain("no-cache");

  // Another family without an approved link, and a signed-out visitor, get nothing.
  const sari = await signIn(browser, "Sari");
  expect((await sari.request.get(src)).status()).toBe(404);
  const anon = await (await browser.newContext()).request.get(new URL(src, andi.url()).toString());
  expect(anon.status()).toBe(401);
});

test("sambung dua pohon dengan Kode Keluarga dan persetujuan", async ({ browser }) => {
  const sari = await signIn(browser, "Sari");
  await sari.goto("/sambung");
  const code = (await sari.locator(".code").textContent())?.trim() ?? "";
  expect(code).toMatch(/^FAM-[0-9A-Z]{4}-[0-9A-Z]{3}$/);

  const andi = await signIn(browser, "Andi");
  await andi.goto("/sambung");
  // Typed loosely on purpose: lower case and spaces are normalized.
  await andi.getByLabel("Kode keluarga").fill(code.toLowerCase().replaceAll("-", " "));
  await andi.getByRole("button", { name: "Cari keluarga" }).click();
  await andi.locator("button.match").first().click();
  await expect(andi.getByText(/mereka bisa melihat nama, foto, dan tahun lahir semua anggota keluarga Anda/)).toBeVisible();
  await andi.getByRole("button", { name: "Kirim permintaan sambung" }).click();
  await expect(andi.getByText(/Permintaan terkirim/)).toBeVisible();

  await sari.reload();
  await sari.getByRole("button", { name: "Setujui" }).click();
  // Approving is confirmed first, then the result is said out loud with a way to see it.
  await expect(sari.getByText(/Sambungkan pohon dengan/)).toBeVisible();
  await sari.getByRole("button", { name: "Ya, sambungkan" }).click();
  await expect(sari.locator(".toast")).toContainText("sudah tersambung");
  await expect(sari.getByRole("button", { name: "Setujui" })).toHaveCount(0);
  await sari.locator(".toast").getByRole("link", { name: "Lihat di pohon" }).click();
  await sari.waitForURL("**/pohon");

  await andi.goto("/pohon");
  await expect(andi.locator(".pc.lk").first()).toBeVisible();
});

test("menambah anak dari orang dengan dua pasangan menanyakan orang tua yang satunya", async ({ browser }) => {
  const page = await signIn(browser, "Andi");
  await page.goto("/tambah");
  // Andi already has Sari: the wizard says so before a second spouse is added.
  await expect(page.getByRole("button", { name: /Pasangan/ })).toContainText("Sudah punya pasangan: Sari");
  await page.getByRole("button", { name: /^Pasangan/ }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByLabel("Nama depan").fill("Rina");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Perempuan" }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: /Tidak tahu/ }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Simpan ke pohon" }).click();
  await page.waitForURL("**/pohon");

  await page.goto("/tambah");
  await page.getByRole("button", { name: /^Anak/ }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await expect(page.getByRole("heading", { name: "Anak dari Anda dan siapa?" })).toBeVisible();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await expect(page.locator(".err")).toContainText("Pilih salah satu");
  await page.getByRole("button", { name: /Rina/ }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByLabel("Nama depan").fill("Gilang");
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: "Laki-laki" }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: /Tidak tahu/ }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await page.getByRole("button", { name: /Sudah wafat/ }).click();
  await page.getByRole("button", { name: "Lanjut" }).click();
  // Death year and burial place are two screens now.
  await expect(page.getByRole("heading", { name: "Kapan Gilang wafat?" })).toBeVisible();
  await page.getByRole("button", { name: "Lanjut" }).click();
  await expect(page.getByRole("heading", { name: "Di mana Gilang dimakamkan?" })).toBeVisible();
  await expect(page.locator(".card")).toContainText("Anak dari Anda dan Rina");
  await page.getByRole("button", { name: "Simpan ke pohon" }).click();
  await page.waitForURL("**/pohon");

  await page.goto("/daftar");
  await page.getByText("Gilang").first().click();
  await expect(page.locator("dialog[open]")).toContainText(/Orang tua\s*Andi, Rina/);
});

for (const path of ["/", "/masuk", "/pohon", "/daftar", "/tambah", "/sambung", "/hubungan"]) {
  test(`aksesibilitas WCAG 2.2 AA: ${path}`, async ({ browser }) => {
    const page = await signIn(browser, "Andi");
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}
