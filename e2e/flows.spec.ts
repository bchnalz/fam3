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
  await andi.getByRole("button", { name: "Kirim permintaan sambung" }).click();
  await expect(andi.getByText(/Permintaan terkirim/)).toBeVisible();

  await sari.reload();
  await sari.getByRole("button", { name: /Setujui/ }).click();
  await expect(sari.getByRole("button", { name: /Setujui/ })).toHaveCount(0);

  await andi.goto("/pohon");
  await expect(andi.locator(".pc.lk").first()).toBeVisible();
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
