import { test, expect, type Page } from "@playwright/test";
import { installWallet, connect, rejectNext } from "./wallet";
import { ACCOUNTS, chainTools, stack } from "./helpers";

const USDC = 1_000_000n;
let createdOrderId: string;

async function openOrder(page: Page, id: string | bigint) {
  await page.goto(`/order?id=31337:${id}`);
  await expect(page.getByTestId("order-title")).toBeVisible();
}

test.describe.configure({ mode: "serial" });

test("landing page renders, routes work directly, no fake stats", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Together, we buy better.");
  await expect(page.getByText("Payment rules, not delivery guarantees")).toBeVisible();
  await expect(page.getByText(/No offers on Local development chain yet|Order #/).first()).toBeVisible();
  for (const path of ["/explore", "/create", "/dashboard", "/help", "/terms", "/privacy", "/status", "/receipt?id=31337:999", "/order?id=bad"]) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
  }
  await expect(page.getByText("Invalid order link")).toBeVisible();
  // The help page explains the exposure caps and shared capacity.
  await page.goto("/help");
  await expect(page.getByRole("heading", { name: "5. Limits on what COTALLY holds" })).toBeVisible();
  await expect(page.getByText(/at most 200 QUSDC/)).toBeVisible();
  await page.screenshot({ path: "tests/e2e/.artifacts/landing.png", fullPage: true });
});

test("wallet unavailable: read-only browsing and clear guidance", async ({ page, browser }) => {
  await page.goto("/");
  await page.getByTestId("connect-wallet").first().click();
  await expect(page.getByText("No browser wallet detected")).toBeVisible();
  await expect(page.getByTestId("no-wallet")).toContainText("browser wallet extension");
  // A phone cannot install an extension: it is told to use a wallet app's built-in browser instead.
  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const p = await phone.newPage();
  await p.goto("/");
  await p.getByTestId("connect-wallet").first().click();
  await expect(p.getByTestId("no-wallet")).toContainText("inside a wallet app's built-in browser");
  await phone.close();
});

test("rejected connection request is reported without state change", async ({ page }) => {
  const s = stack();
  await installWallet(page, { rpcUrl: s.rpcUrl, account: ACCOUNTS.merchant.address });
  await page.goto("/");
  await rejectNext(page, "eth_requestAccounts");
  await page.getByTestId("connect-wallet").first().click();
  await page.getByTestId("connector-test.cotally.e2e").click();
  await expect(page.getByText(/cancelled the request/i)).toBeVisible();
  await expect(page.getByTestId("wallet-connected")).toHaveCount(0);
});

test("merchant creates an offer: validation, review, signed metadata, receipt-derived order ID", async ({ page }) => {
  const s = stack();
  await installWallet(page, { rpcUrl: s.rpcUrl, account: ACCOUNTS.merchant.address });
  await page.goto("/create");
  await connect(page);
  // Step 1
  await page.getByTestId("next-step").click();
  await expect(page.getByText("At least 3 characters").first()).toBeVisible();
  await page.getByTestId("f-title").fill("Smart contract security workshop seat");
  await page.getByTestId("f-description").fill("Two-hour live online workshop on reentrancy and token integration risks.");
  await page.getByTestId("f-timeline").fill("Within 7 days of acceptance");
  await page.getByTestId("f-fulfilment").fill("Calendar invite sent to the email you provide to the merchant.");
  await page.getByTestId("f-terms").fill("Seats are non-transferable. Recording provided afterwards.");
  await page.getByTestId("f-display-name").fill("Reentrancy Lab");
  await page.getByTestId("f-ack").check();
  await page.getByTestId("next-step").click();
  // Step 2: invalid tiers first
  await page.getByTestId("f-tier-price-1").fill("95");
  await expect(page.getByText(/Each tier price must be lower than the previous price/)).toBeVisible();
  await page.getByTestId("next-step").click();
  await expect(page.getByRole("heading", { name: "Pricing" })).toBeVisible(); // blocked
  await page.getByTestId("f-tier-price-1").fill("80");
  await expect(page.getByTestId("pricing-preview")).toContainText("800.00"); // 10 units x 80
  // Economics check: 9 units earn 810 but 10 earn 800, so the 10-unit tier is a cliff even before costs.
  await expect(page.getByTestId("eco-issue")).toHaveCount(1);
  await expect(page.getByTestId("eco-issue")).toContainText("When unit 10 is funded your estimated revenue falls from 810 to 800");
  await expect(page.getByTestId("eco-corrections")).toHaveText("Tier at 10 units: 80 → 81 mQUSDC");
  // With fixed costs of 300 and 20 per unit, 3 units earn 3·(100−20) = 240 < 300, so the minimum must rise to 4.
  await page.getByTestId("eco-fixed").fill("300");
  await page.getByTestId("eco-variable").fill("20");
  await expect(page.getByTestId("eco-corrections")).toContainText("Minimum to succeed: 3 → 4 units"); // 4·80 = 320 ≥ 300
  await page.getByTestId("eco-fixed").fill("");
  await page.getByTestId("eco-variable").fill("");
  await page.getByTestId("eco-apply").click();
  await expect(page.getByTestId("f-tier-price-1")).toHaveValue("81");
  await expect(page.getByTestId("eco-verdict")).toContainText("Correction applied. No cliffs");
  await page.getByTestId("next-step").click();
  // Step 3 timing defaults are valid
  await page.getByTestId("next-step").click();
  // Step 4 payout
  await page.getByRole("button", { name: "Use connected wallet" }).click();
  await page.getByTestId("f-confirm-payout").check();
  await page.getByTestId("next-step").click();
  // Step 5 review
  await expect(page.getByTestId("review-base")).toHaveText(/^100\.00\s*mQUSDC$/);
  await expect(page.getByTestId("review-tiers")).toHaveText("5+ → 90.00 · 10+ → 81.00");
  await expect(page.getByTestId("review-hash")).toHaveText(/^0x[0-9a-f]{64}$/);
  await page.getByTestId("f-confirm-immutable").check();
  await page.getByTestId("create-submit").click();
  await expect(page.getByTestId("create-success")).toBeVisible({ timeout: 60_000 });
  const url = await page.getByTestId("share-url").textContent();
  createdOrderId = /31337:(\d+)/.exec(url!)![1]!;
  expect(Number(createdOrderId)).toBeGreaterThan(0);
  await expect(page.getByText("Description not stored")).toHaveCount(0);
});

test("buyer: wrong network, insufficient balance, exact approval, rejected join, successful join", async ({ page }) => {
  const s = stack();
  await installWallet(page, { rpcUrl: s.rpcUrl, account: ACCOUNTS.buyerA.address, chainId: 1983 });
  await openOrder(page, createdOrderId);
  await expect(page.getByTestId("integrity-verified")).toBeVisible();
  await expect(page.getByTestId("tier-table")).toContainText("90.00");
  // The merchant's name comes from the hash-verified description and is labelled as self-described.
  await expect(page.getByText("Reentrancy Lab", { exact: true })).toBeVisible();
  await expect(page.getByText("Given by the merchant, not an identity check.")).toBeVisible();
  await expect(page.getByTestId("sold-by")).toContainText("Sold by Reentrancy Lab (name given by the merchant");
  await connect(page);
  await expect(page.getByText("Wrong network")).toBeVisible();
  await page.getByTestId("switch-network").click();
  await expect(page.getByText("Wrong network")).toHaveCount(0);
  await page.getByTestId("qty-input").fill("0");
  await expect(page.getByText("Enter a whole number of units")).toBeVisible();
  await page.getByTestId("qty-input").fill("21");
  await expect(page.getByText(/Only 20 units remain/)).toBeVisible();
  await page.getByTestId("qty-input").fill("3");
  await expect(page.getByTestId("deposit-amount")).toHaveText(/^300\.00\s*mQUSDC$/);
  // Minimum of 3: the failure note names the minimum and both deadlines.
  await expect(page.getByTestId("failure-outcome")).toContainText("If fewer than 3 units are funded by");
  await expect(page.getByTestId("failure-outcome")).toContainText("or the merchant has not accepted by");
  // The ladder previews the buyer's 3 units against the committed schedule (2 more after them reach 90).
  await expect(page.getByTestId("price-ladder")).toContainText("2 more units after yours lowers everyone's price to 90.00 mQUSDC");
  await page.screenshot({ path: "tests/e2e/.artifacts/checkout.png", fullPage: true });
  await expect(page.getByTestId("join-steps")).toContainText("Approve (current step)");
  await page.getByTestId("risk-ack").check();
  await page.getByTestId("approve-button").click();
  await expect(page.getByText("Approval confirmed")).toBeVisible();
  await expect(page.getByTestId("allowance")).toHaveText("300.00");
  await expect(page.getByTestId("join-steps")).toContainText("Approved (done)");
  // user cancels the deposit in the wallet
  await rejectNext(page, "eth_sendTransaction");
  await page.getByTestId("join-button").click();
  await expect(page.getByText("Request cancelled")).toBeVisible();
  await expect(page.getByTestId("buyer-position")).toHaveCount(0);
  await page.getByTestId("join-button").click();
  await expect(page.getByText("Deposit confirmed on-chain")).toBeVisible();
  await expect(page.getByTestId("position-units")).toHaveText("3");
  await expect(page.getByTestId("funded-units")).toHaveText("3 / 20");
  // After depositing, the buyer is told what happens next, with the order's real deadlines.
  await expect(page.getByTestId("next-steps")).toContainText("Funding closes");
  await expect(page.getByTestId("next-steps")).toContainText("If at least 3 units are funded");
  // Explore shows the lowest committed price for an open tiered order (100 -> 90 at 5 -> 81 at 10).
  await page.goto("/explore");
  await expect(page.getByTestId(`offer-price-${createdOrderId}`)).toContainText("As low as 81.00");
});

test("unfunded wallet sees insufficient balance and cannot sign", async ({ page }) => {
  const s = stack();
  await installWallet(page, { rpcUrl: s.rpcUrl, account: ACCOUNTS.unfunded.address });
  await openOrder(page, createdOrderId);
  await connect(page);
  await page.getByTestId("risk-ack").check();
  await expect(page.getByText("Insufficient token balance")).toBeVisible();
  await expect(page.getByTestId("approve-button")).toBeDisabled();
});

test("second buyer joins; page refresh keeps live on-chain state", async ({ page }) => {
  const s = stack();
  await installWallet(page, { rpcUrl: s.rpcUrl, account: ACCOUNTS.buyerB.address });
  await openOrder(page, createdOrderId);
  await connect(page);
  await page.getByTestId("qty-input").fill("2");
  await expect(page.getByTestId("potential-rebate")).toHaveText(/^20\.00\s*mQUSDC$/); // 5 units -> 90, rebate 10 x 2
  await page.getByTestId("risk-ack").check();
  await page.getByTestId("approve-button").click();
  await expect(page.getByText("Approval confirmed")).toBeVisible();
  await page.getByTestId("join-button").click();
  await expect(page.getByText("Deposit confirmed on-chain")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("funded-units")).toHaveText("5 / 20");
  await expect(page.getByTestId("current-price")).toHaveText(/^90\.00\s*mQUSDC$/);
});

test("merchant accepts after funding closes and withdraws; buyers claim rebates; receipt reconciles", async ({ page, browser }) => {
  const t = chainTools();
  const o = await t.order(BigInt(createdOrderId));
  await t.travelTo(o.fundingDeadline + 1n);
  await installWallet(page, { rpcUrl: t.s.rpcUrl, account: ACCOUNTS.merchant.address });
  await openOrder(page, createdOrderId);
  await expect(page.getByTestId("active-tier-label")).toHaveText("← applies if the merchant accepts");
  await expect(page.getByTestId("acceptance-window")).toContainText("If the merchant has not accepted by then, every buyer can claim a full refund.");
  await connect(page);
  await page.getByTestId("accept-order").click();
  await expect(page.getByText("Order accepted on-chain")).toBeVisible();
  await page.getByTestId("claim-proceeds").click();
  await expect(page.getByText("Proceeds transferred to the payout address")).toBeVisible();

  const ctx = await browser.newContext();
  const buyer = await ctx.newPage();
  await installWallet(buyer, { rpcUrl: t.s.rpcUrl, account: ACCOUNTS.buyerA.address });
  await openOrder(buyer, createdOrderId);
  await connect(buyer);
  await expect(buyer.getByTestId("claimable-rebate")).toHaveText(/^30\.00\s*mQUSDC$/);
  // The token symbol inside the primary claim button uses the button's own text colour (readable), not muted grey.
  const symbolColour = await buyer.getByTestId("claim-rebate").evaluate((b) => [getComputedStyle(b).color, getComputedStyle(b.querySelector("[data-symbol]")!).color]);
  expect(symbolColour[1]).toBe(symbolColour[0]);
  await buyer.getByTestId("claim-rebate").click();
  await expect(buyer.getByText("Rebate transferred to your wallet")).toBeVisible();
  await expect(buyer.getByText("Rebate claimed.")).toBeVisible();

  await t.indexNow();
  await buyer.goto(`/receipt?id=31337:${createdOrderId}`);
  await expect(buyer.getByTestId("r-clearing")).toContainText("90.00");
  await expect(buyer.getByTestId("r-merchant")).toContainText("450.00");
  await expect(buyer.getByTestId("r-rebates")).toContainText("50.00");
  await expect(buyer.getByTestId("r-conservation")).toContainText("✓");
  await expect(buyer.getByText("Financially accepted ≠ delivered")).toBeVisible();
  await expect(buyer.getByTestId("receipt-events").locator("li")).toHaveCount(6, { timeout: 30_000 }); // created, 2 joins, accepted, proceeds, rebate
  await buyer.screenshot({ path: "tests/e2e/.artifacts/receipt.png", fullPage: true });
  await ctx.close();
});

test("failed minimum: buyer claims a full refund; dashboard lists the position", async ({ page }) => {
  const t = chainTools();
  const id = await t.createOrder({ min: 10, max: 20, base: 25n * USDC, tiers: [{ thresholdUnits: 10, pricePerUnit: 20n * USDC }] });
  await installWallet(page, { rpcUrl: t.s.rpcUrl, account: ACCOUNTS.buyerA.address });
  await openOrder(page, id);
  await connect(page);
  await page.getByTestId("qty-input").fill("2");
  await page.getByTestId("risk-ack").check();
  await page.getByTestId("approve-button").click();
  await expect(page.getByText("Approval confirmed")).toBeVisible();
  await page.getByTestId("join-button").click();
  await expect(page.getByText("Deposit confirmed on-chain")).toBeVisible();
  const o = await t.order(id);
  await t.travelTo(o.fundingDeadline + 1n);
  await page.reload();
  await expect(page.getByTestId("status-detail")).toContainText("full refund");
  // A failed order never presents a price as current or provisional.
  await expect(page.getByTestId("active-tier-label")).toHaveText("← where funding closed (not charged)");
  await expect(page.getByTestId("tier-table")).not.toContainText("provisional");
  await expect(page.getByTestId("price-ladder").locator("figcaption")).toContainText("no price is charged");
  await expect(page.getByTestId("claimable-refund")).toHaveText(/^50\.00\s*mQUSDC$/);
  // The dashboard summarises what is waiting to be claimed.
  await page.goto("/dashboard");
  await expect(page.getByTestId("claim-summary")).toContainText(/You have 50\.00\s*mQUSDC to claim/);
  await expect(page.getByTestId("tile-joined")).toBeVisible();
  await expect(page.getByTestId(`buyer-row-${id}`)).toContainText(/Claim 50\.00\s*mQUSDC/);
  await openOrder(page, id);
  await expect(page.getByTestId("claimable-refund")).toHaveText(/^50\.00\s*mQUSDC$/);
  await page.getByTestId("claim-refund").click();
  await expect(page.getByText("Refund transferred to your wallet")).toBeVisible();
  // The claim button is gone: keyboard focus lands on the confirmation instead of the top of the page.
  await expect(page.getByTestId("claim-result")).toBeFocused();
  await expect(page.getByText("Full refund claimed.")).toBeVisible();
  await page.goto("/dashboard");
  await expect(page.getByTestId(`buyer-row-${id}`)).toContainText("Refund claimed");
  // A failed order is never shown with a "provisional" price on the dashboard.
  await expect(page.getByTestId(`buyer-row-${id}`)).toContainText("Not charged: full refund");
  await expect(page.getByTestId(`buyer-row-${id}`)).not.toContainText("Provisional");
  // The status page reports the contract's live liabilities against the global cap.
  await page.goto("/status");
  const capacity = page.getByTestId("capacity-31337");
  await expect(capacity).toContainText("Owed across all orders");
  await expect(capacity).toContainText(/Global cap.+\(\d+(\.\d+)?% used\)/);
  await expect(capacity).toContainText("Room for new deposits");
  await expect(capacity).toContainText("fully backed");
});

test("API outage: on-chain terms and claims still work, metadata clearly unavailable", async ({ page }) => {
  const t = chainTools();
  const id = await t.createOrder({ min: 1, max: 5, base: 10n * USDC, tiers: [{ thresholdUnits: 2, pricePerUnit: 8n * USDC }] });
  await page.route(`${t.s.apiUrl}/**`, (r) => r.abort());
  await installWallet(page, { rpcUrl: t.s.rpcUrl, account: ACCOUNTS.buyerB.address });
  await openOrder(page, id);
  await expect(page.getByText("Description service unavailable")).toBeVisible();
  await expect(page.getByTestId("tier-table")).toContainText("8.00");
  await connect(page);
  await page.getByTestId("qty-input").fill("1");
  // Minimum of 1: only the acceptance deadline can make this order fail.
  await expect(page.getByTestId("failure-outcome")).toContainText("If the merchant has not accepted by");
  await expect(page.getByTestId("failure-outcome")).not.toContainText("fewer than");
  await page.getByTestId("risk-ack").check();
  await page.getByTestId("approve-button").click();
  await expect(page.getByText("Approval confirmed")).toBeVisible();
  await page.getByTestId("join-button").click();
  await expect(page.getByText("Deposit confirmed on-chain")).toBeVisible();
  await page.goto("/explore");
  await expect(page.getByTestId("offer-source")).toContainText("directly from the QIE contract");
});

test("tampered metadata is flagged and financial terms still come from chain", async ({ page }) => {
  const s = stack();
  await page.route(`${s.apiUrl}/api/v1/metadata/**`, async (route) => {
    const res = await route.fetch();
    const body = await res.json();
    body.data.canonicalJson = body.data.canonicalJson.replace("Smart contract", "Guaranteed refund");
    await route.fulfill({ response: res, json: body });
  });
  await openOrder(page, createdOrderId);
  await expect(page.getByText("Integrity warning: description does not match the on-chain hash")).toBeVisible();
  await expect(page.getByTestId("tier-table")).toContainText("90.00");
  // A description that fails the hash check never supplies a merchant name.
  await expect(page.getByText("Reentrancy Lab")).toHaveCount(0);
});

test("mobile viewport: checkout usable without horizontal overflow", async ({ browser }) => {
  const s = stack();
  const ctx = await browser.newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await installWallet(page, { rpcUrl: s.rpcUrl, account: ACCOUNTS.buyerB.address });
  // Wide fonts (Linux/Windows defaults) and the 320px minimum: macOS system-ui alone hid a real overflow found in CI.
  const problems: string[] = [];
  // Phones (320, 360) and tablet/small-laptop widths (768, 1024): the header once overflowed at 768.
  for (const width of [320, 360, 768, 1024]) {
    await page.setViewportSize({ width, height: 780 });
    for (const path of ["/", "/create", "/explore", "/dashboard", "/status", `/order?id=31337:${createdOrderId}`, `/receipt?id=31337:${createdOrderId}`]) {
      await page.goto(path);
      await expect(page.locator("h1").first()).toBeVisible();
      await page.waitForTimeout(700); // let live contract reads render
      await page.addStyleTag({ content: "body, button, input, select { font-family: Verdana, 'DejaVu Sans', sans-serif !important; }" });
      const r = await page.evaluate(() => {
        const max = document.documentElement.clientWidth;
        const wide = [...document.querySelectorAll("body *")].filter((el) => el.getBoundingClientRect().right > max + 1).map((el) => `${el.tagName}.${String(el.className).slice(0, 40)}`);
        return { over: document.documentElement.scrollWidth - max, wide: wide.slice(-2) };
      });
      if (r.over > 1) problems.push(`${width}px ${path} overflows by ${r.over}px: ${r.wide.join(" | ")}`);
    }
  }
  expect(problems).toEqual([]);
  // The menu button exists below 1024 px; check it at phone width.
  await page.setViewportSize({ width: 360, height: 780 });
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("navigation", { name: "Mobile" })).toBeVisible();
  await page.screenshot({ path: "tests/e2e/.artifacts/mobile-receipt.png", fullPage: true });
  await ctx.close();
});

test("keyboard: skip link and focusable controls", async ({ page }) => {
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(page.getByText("Skip to content")).toBeFocused();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  const focused = await page.evaluate(() => document.activeElement?.tagName);
  expect(["A", "BUTTON", "SELECT"]).toContain(focused);
});

test("hero headline is never stuck hidden; theme follows the system while the page is open", async ({ browser }) => {
  // The first headline line sits inside an overflow-hidden mask; while hidden it is translated below the mask.
  const lineInsideMask = async (page: Page) => {
    const mask = page.locator("h1 .line-mask").first();
    const m = await mask.boundingBox();
    const s = await mask.locator(":scope > span").boundingBox();
    return Boolean(m && s && s.y < m.y + m.height - 1);
  };

  // Without JavaScript nothing waits for a reveal: the headline is in place on first paint.
  const noJs = await browser.newContext({ javaScriptEnabled: false });
  const a = await noJs.newPage();
  await a.goto("/");
  expect(await lineInsideMask(a)).toBe(true);
  await noJs.close();

  // Phone width with JavaScript: the above-the-fold headline reveals on load without scrolling.
  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true });
  const b = await phone.newPage();
  await b.goto("/");
  await expect(b.locator("h1 .line-mask").first()).toHaveClass(/is-in/, { timeout: 5_000 });
  await expect.poll(() => lineInsideMask(b), { timeout: 5_000 }).toBe(true);
  // A system theme change applies without a reload.
  await b.emulateMedia({ colorScheme: "dark" });
  await expect(b.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
  await b.emulateMedia({ colorScheme: "light" });
  await expect(b.locator("html")).not.toHaveClass(/(^|\s)dark(\s|$)/);
  await phone.close();

  // Reduced motion: no hidden-until-revealed state at all.
  const calm = await browser.newContext({ reducedMotion: "reduce" });
  const c = await calm.newPage();
  await c.goto("/");
  await expect(c.locator("html")).not.toHaveClass(/js-reveal/);
  expect(await lineInsideMask(c)).toBe(true);
  await calm.close();
});

test("marketplace keeps its ivory canvas in dark mode; the rest of dark mode is aubergine", async ({ browser }) => {
  const colours = async (page: Page) =>
    page.evaluate(() => {
      const surface = document.querySelector(".surface-ivory") as HTMLElement;
      return {
        body: getComputedStyle(document.body).backgroundColor,
        surface: getComputedStyle(surface).backgroundColor,
        heading: getComputedStyle(surface.querySelector("h1, h2")!).color,
      };
    });
  const ivory = "rgb(247, 245, 239)";
  const ink = "rgb(27, 22, 34)";

  const dark = await browser.newContext({ colorScheme: "dark" });
  const d = await dark.newPage();
  await d.goto("/explore");
  await expect(d.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
  expect(await colours(d)).toEqual({ body: "rgb(23, 18, 28)", surface: ivory, heading: ink });
  await dark.close();

  const light = await browser.newContext({ colorScheme: "light" });
  const l = await light.newPage();
  await l.goto("/explore");
  expect(await colours(l)).toEqual({ body: ivory, surface: ivory, heading: ink });
  await light.close();
});

test("order page and receipt do not shift while the order and its description load", async ({ browser }) => {
  // Real-world latency: the description arrives after the order (it needs the order's offer hash first).
  const results: Record<string, number> = {};
  for (const [path, label] of [[`/order?id=31337:${createdOrderId}`, "order"], [`/receipt?id=31337:${createdOrderId}`, "receipt"]] as const) {
    for (const width of [375, 1440]) {
      const ctx = await browser.newContext({ viewport: { width, height: width < 800 ? 812 : 900 }, isMobile: width < 800 });
      const page = await ctx.newPage();
      await page.route("**/api/v1/metadata/**", async (route) => {
        await new Promise((r) => setTimeout(r, 800));
        await route.continue();
      });
      await page.addInitScript(() => {
        (window as unknown as { __cls: number }).__cls = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
        }).observe({ type: "layout-shift", buffered: true });
      });
      await page.goto(path);
      await expect(page.getByText(/Smart contract security workshop seat/).first()).toBeVisible();
      await page.waitForTimeout(3000); // let every late read land
      results[`${label}@${width}`] = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
      await ctx.close();
    }
  }
  console.log("CLS", JSON.stringify(results));
  for (const [k, v] of Object.entries(results)) expect(v, `cumulative layout shift on ${k}`).toBeLessThan(0.1);
});

test("a slow description service never hides the on-chain terms for long", async ({ page }) => {
  // The order view waits for the description only up to a short cap, then shows the contract terms anyway.
  await page.route("**/api/v1/metadata/**", async (route) => {
    await new Promise((r) => setTimeout(r, 6000));
    await route.continue().catch(() => {});
  });
  const started = Date.now();
  await page.goto(`/order?id=31337:${createdOrderId}`);
  await expect(page.getByTestId("tier-table")).toBeVisible({ timeout: 4500 });
  expect(Date.now() - started).toBeLessThan(4500);
});

test("keyboard-only buyer can approve and deposit without losing their place", async ({ page }) => {
  const t = chainTools();
  const id = await t.createOrder({ min: 1, max: 5, base: 2n * USDC, tiers: [{ thresholdUnits: 3, pricePerUnit: USDC }] });
  await installWallet(page, { rpcUrl: t.s.rpcUrl, account: ACCOUNTS.buyerB.address });
  await openOrder(page, id);
  await connect(page);
  const qty = page.getByTestId("qty-input");
  await qty.focus();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("1");
  const tabTo = async (testId: string) => {
    for (let i = 0; i < 25; i++) {
      if (await page.evaluate((id) => document.activeElement?.getAttribute("data-testid") === id, testId)) return;
      await page.keyboard.press("Tab");
    }
    throw new Error(`could not reach ${testId} with the keyboard`);
  };
  await tabTo("risk-ack");
  await page.keyboard.press("Space");
  await expect(page.getByTestId("risk-ack")).toBeChecked();
  await tabTo("approve-button");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Approval confirmed")).toBeVisible();
  // The approve button disappears after approval: focus must move to the deposit button, not drop to the page.
  await expect(page.getByTestId("join-button")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Deposit confirmed on-chain")).toBeVisible();
  await expect(page.getByTestId("position-units")).toHaveText("1");
});
