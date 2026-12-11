import { copyFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { HOME, ROOT, config } from "./store.mjs";
import { makeVideo } from "./video.mjs";
import { checkAccount, dismissTips, openChrome, pause, snap } from "./browser.mjs";

/* Reads each product from the showcase as TikTok Studio shows it when
   attaching a product: whether it's there, and its price. Opens a draft photo
   post to get to that list, and discards it. Posts nothing. */

export async function readShowcase(productIds) {
  const { page, close, detach } = await openChrome();
  page.on("dialog", (d) => d.accept().catch(() => {}));
  const out = {};
  let ok = false;
  try {
    await page.goto("https://www.tiktok.com/", { waitUntil: "domcontentloaded" });
    await pause(2500);
    await checkAccount(page, config().handle);
    await page.goto("https://www.tiktok.com/tiktokstudio/upload", { waitUntil: "domcontentloaded" });
    await pause(4000);
    // Any picture will do: the draft is thrown away. An account that posts videos (config.json "postAs") gets a short
    // video of that picture, since only video posts offer it the product link.
    const picture = join(ROOT, "assets", "neutonic-blue-raspberry-cans", "photo-1.jpg");
    if (config().postAs === "video") {
      const dir = join(HOME, "out", "showcase-check");
      mkdirSync(dir, { recursive: true });
      copyFileSync(picture, join(dir, "1.jpg"));
      await page.locator('input[type="file"]').last().setInputFiles(makeVideo([join(dir, "1.jpg")]));
      await page.getByText(/^Uploaded\b/).first().waitFor({ timeout: 180_000 }).catch(() => {});
      await pause(2000);
      await dismissTips(page);
    } else {
      await page.getByRole("tab", { name: "Photos" }).click();
      await pause(1500);
      await page.locator('input[type="file"]').last().setInputFiles(picture);
      await page.getByRole("button", { name: "Add sound" }).waitFor({ timeout: 90_000 });
    }
    await pause(2500);
    await page.getByRole("button", { name: "Add", exact: true }).click();
    await pause(2000);
    await page.getByRole("button", { name: "Next" }).click();
    await pause(3000);
    const search = page.getByPlaceholder("Search products");
    for (const id of productIds) {
      await search.fill("");
      await search.pressSequentially(id, { delay: 30 });
      await page.keyboard.press("Enter");
      await pause(3500);
      const row = page.locator("tr").filter({ hasText: id }).first();
      if (!(await row.count())) {
        out[id] = null;
        continue;
      }
      const text = (await row.innerText()).replace(/\s+/g, " ");
      out[id] = { price: /£\s?([\d.]+)/.exec(text)?.[1] ?? "", text };
    }
    await snap(page, "showcase");
    await page.getByRole("button", { name: "Cancel" }).last().click().catch(() => {});
    await pause(1000);
    await page.getByRole("button", { name: "Discard" }).click().catch(() => {});
    await pause(1500);
    await page.getByRole("button", { name: "Discard" }).last().click().catch(() => {});
    await pause(1000);
    ok = true;
    return out;
  } finally {
    if (ok) await close();
    else await detach();
  }
}
