import AxeBuilder from "@axe-core/playwright";
import { type Browser, devices, expect, type Page, test } from "@playwright/test";

/** Layout and accessibility checks that a scan of the first screen at 18px does not catch. */

async function signInAndi(browser: Browser, opts: Parameters<Browser["newContext"]>[0] = {}): Promise<Page> {
  // A context made from `browser` does not inherit the project device, so ask for the phone explicitly.
  const page = await (await browser.newContext({ ...devices["Pixel 7"], ...opts })).newPage();
  await page.goto("/masuk");
  await page.getByRole("button", { name: /Masuk sebagai Andi/ }).click();
  await page.waitForURL("**/pohon");
  return page;
}

async function setTextSize(page: Page, px: 18 | 21 | 24) {
  await page.evaluate((v) => localStorage.setItem("fam3:fs", String(v)), px);
  await page.reload();
  await page.waitForLoadState("networkidle");
}

async function axe(page: Page) {
  const r = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
}

/** WCAG relative-luminance contrast between two computed rgb() colors. */
function contrast(a: string, b: string): number {
  const lum = (c: string) => {
    const [r, g, bl] = (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map((x) => {
      const v = Number(x) / 255;
      return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (bl ?? 0);
  };
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

for (const size of [18, 24] as const) {
  test(`dialog orang ada di tengah layar dan lolos axe (teks ${size})`, async ({ browser }) => {
    const page = await signInAndi(browser);
    await setTextSize(page, size);
    await page.goto("/daftar");
    await page.locator(".prow").first().click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await page.waitForTimeout(400);
    const box = await dialog.boundingBox();
    const vw = page.viewportSize()?.width ?? 0;
    if (!box) throw new Error("dialog has no box");
    expect(Math.abs(box.x - (vw - box.x - box.width))).toBeLessThanOrEqual(2);
    expect(box.y).toBeGreaterThan(0);
    expect(await axe(page)).toEqual([]);
  });
}

test("ukuran teks 24 ikut membesarkan kartu pohon, menu, dan judul", async ({ browser }) => {
  const page = await signInAndi(browser);
  const cardFont = () => page.locator(".pc b").first().evaluate((e) => Number.parseFloat(getComputedStyle(e).fontSize));
  const cardWidth = () => page.locator(".pc").first().evaluate((e) => (e as HTMLElement).offsetWidth);
  const at18 = { font: await cardFont(), width: await cardWidth() };
  await setTextSize(page, 24);
  expect(await cardFont()).toBeCloseTo((at18.font * 24) / 18, 0);
  expect(await cardWidth()).toBeCloseTo((at18.width * 24) / 18, -1);

  // The grid grows with the cards: no two cards in the same row overlap.
  const overlaps = await page.locator(".pc").evaluateAll((cards) => {
    const boxes = cards.map((c) => c.getBoundingClientRect());
    let n = 0;
    for (const [i, a] of boxes.entries())
      for (const b of boxes.slice(i + 1)) if (a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom) n++;
    return n;
  });
  expect(overlaps).toBe(0);

  for (const path of ["/pohon", "/daftar", "/tambah", "/sambung", "/hubungan"]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>(".nav a, .top h1")].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent),
    );
    expect(clipped, path).toEqual([]);
    expect(await axe(page), path).toEqual([]);
  }
});

test("ikon Tambah tetap kontras saat tab Tambah aktif", async ({ browser }) => {
  const page = await signInAndi(browser);
  await page.goto("/tambah");
  const { bg, fg } = await page.locator('.nav a[aria-current="page"] .ic').evaluate((e) => {
    const s = getComputedStyle(e);
    return { bg: s.backgroundColor, fg: s.color };
  });
  expect(contrast(bg, fg)).toBeGreaterThanOrEqual(3);
});

test("kurangi gerakan: kartu pohon langsung terbuka tanpa animasi", async ({ browser }) => {
  const page = await signInAndi(browser, { reducedMotion: "reduce" });
  const card = page.locator(".pc.me");
  await card.click();
  const more = card.locator(".more");
  const early = await more.evaluate((e) => e.getBoundingClientRect().height);
  await page.waitForTimeout(500);
  const late = await more.evaluate((e) => e.getBoundingClientRect().height);
  expect(late).toBeGreaterThan(0);
  expect(early).toBeCloseTo(late, 0);
});

test("Ganti kode minta konfirmasi dulu, dan Batal tidak mengubah apa pun", async ({ browser }) => {
  const page = await signInAndi(browser);
  await page.goto("/sambung");
  const code = await page.locator(".code").textContent();
  await page.getByRole("button", { name: /Ganti kode/ }).click();
  await expect(page.getByRole("group", { name: "Ganti Kode Keluarga?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Ya, ganti kode" })).toBeFocused();
  expect(await axe(page)).toEqual([]);
  await page.getByRole("button", { name: "Batal" }).click();
  await expect(page.getByRole("button", { name: /Ganti kode/ })).toBeFocused();
  await expect(page.locator(".code")).toHaveText(code ?? "");
});

test("menu Aa: ganti ukuran teks, lihat siapa yang masuk, lalu Keluar", async ({ browser }) => {
  const page = await signInAndi(browser);
  await page.getByRole("button", { name: /Ukuran teks dan akun/ }).click();
  const menu = page.getByRole("dialog", { name: "Tampilan dan akun" });
  await expect(menu).toContainText("Andi Pratama");
  await menu.getByRole("button", { name: "Aa 24" }).click();
  await expect(page.locator("html")).toHaveCSS("font-size", "24px");
  expect(await axe(page)).toEqual([]);
  await menu.getByRole("button", { name: "Aa 18" }).click();
  await menu.getByRole("button", { name: "Keluar" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/pohon"));
  await page.goto("/pohon");
  await page.waitForURL("**/masuk");
});

test("pohon bisa digeser dengan tombol dan keyboard, tanpa gestur", async ({ browser }) => {
  const page = await signInAndi(browser);
  const world = page.locator(".world");
  const before = await world.evaluate((e) => (e as HTMLElement).style.transform);
  await page.getByRole("button", { name: "Geser" }).click();
  await page.getByRole("button", { name: "Kanan →" }).click();
  await expect.poll(() => world.evaluate((e) => (e as HTMLElement).style.transform)).not.toBe(before);
  await page.getByRole("button", { name: "Ke saya" }).click();

  // Tab moves through cards; a card that was off screen is brought into view.
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press("Tab");
    const focused = page.locator(".pc:focus");
    if (await focused.count()) await expect(focused).toBeInViewport();
  }
});
