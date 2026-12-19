import { expect, test } from "@playwright/test";

test("aplikasi bisa dipasang: manifest, ikon, dan service worker", async ({ page, request }) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.display).toBe("standalone");
  expect(manifest.start_url).toBe("/pohon");
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  expect(manifest.icons.some((i: { purpose?: string }) => i.purpose === "maskable")).toBe(true);

  const sw = await request.get("/sw.js");
  expect(sw.headers()["cache-control"]).toContain("no-cache");
  expect(await sw.text()).toContain("SKIP_WAITING");

  await page.goto("/masuk");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15_000 });
  // Family data must never land in Cache Storage: only build files, icons and /offline.
  const cached = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const key of await caches.keys()) for (const r of await (await caches.open(key)).keys()) urls.push(new URL(r.url).pathname);
    return urls;
  });
  for (const path of cached) expect(path).toMatch(/^(\/_next\/static\/|\/icons\/|\/offline$)/);
});

test("tanpa internet, halaman Tidak ada koneksi muncul", async ({ page, context }) => {
  await page.goto("/masuk");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15_000 });
  await context.setOffline(true);
  await page.goto("/pohon").catch(() => {});
  await expect(page.getByRole("heading", { name: "Tidak ada koneksi internet" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Coba lagi" })).toBeVisible();
  await context.setOffline(false);
});
