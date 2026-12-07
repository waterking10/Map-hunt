const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');

const gameUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;

async function openGame(page) {
  await page.addInitScript(() => {
    window.__entryReadinessInserts = [];
    const client = {
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signInWithOAuth: async () => ({ data: {}, error: null }),
        signOut: async () => ({ error: null })
      },
      from: () => ({ insert: async payload => {
        window.__entryReadinessInserts.push(payload);
        return { error: null };
      } })
    };
    Object.defineProperty(window, 'supabase', {
      configurable: true, get: () => ({ createClient: () => client }), set() {}
    });
  });
  await page.route('https://**', route => route.abort());
  await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
}

async function enterPractice(page) {
  await page.locator('input[name="learningLevel"][value="real-csec"]').check();
  await page.locator('#guestPlayBtn').click();
  await expect(page.locator('#tutorial')).toHaveClass(/active/);
  await page.locator('#beginBtn').click();
  await expect(page.locator('#game')).toHaveClass(/active/);
  await expect(page.locator('#realCsecWorkspace')).toBeVisible();
}

async function expectNoPageOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

async function expectTargetBelowNav(page, selector) {
  await expect.poll(async () => {
    const target = await page.locator(selector).boundingBox();
    const nav = await page.locator('#mobileGameNav').boundingBox();
    const height = await page.evaluate(() => innerHeight);
    return Boolean(target && nav && nav.y >= -1 && nav.y + nav.height <= height
      && target.y >= nav.y + nav.height - 2 && target.y < height - 44);
  }).toBe(true);
}

async function scrollMetrics(page) {
  return page.evaluate(() => {
    const state = selector => {
      const element = document.querySelector(selector);
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height,
        overflowX: style.overflowX, overflowY: style.overflowY, position: style.position };
    };
    return { scrollY, nav: state('#mobileGameNav'), body: state('body'), shell: state('.game-shell') };
  });
}

for (const viewport of [
  { name: 'phone', width: 390, height: 844 },
  { name: 'desktop', width: 1280, height: 900 }
]) {
  test(`${viewport.name} entry shows guest play before account requirements without scrolling`, async ({ page }, testInfo) => {
    await page.setViewportSize(viewport);
    await openGame(page);
    expect(await page.evaluate(() => scrollY)).toBe(0);
    await expect(page.locator('#guestPlayBtn')).toBeInViewport({ ratio: 1 });
    await expect(page.locator('#guestPlayBtn')).toHaveClass(/primary/);
    await expect(page.locator('input[name="learningLevel"]')).toHaveCount(3);
    const order = await page.evaluate(() => {
      const levels = document.querySelector('input[name="learningLevel"]').closest('fieldset');
      const guest = document.querySelector('#guestPlayBtn');
      const auth = document.querySelector('#authPanel');
      const fields = document.querySelector('#accountFields');
      const before = (a, b) => Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
      return { levelsBeforeGuest: before(levels, guest), guestBeforeAuth: before(guest, auth), guestBeforeFields: before(guest, fields) };
    });
    expect(order).toEqual({ levelsBeforeGuest: true, guestBeforeAuth: true, guestBeforeFields: true });
    await expectNoPageOverflow(page);
    await page.screenshot({ path: testInfo.outputPath(`${viewport.name}-entry.png`) });
    await enterPractice(page);
    expect(await page.evaluate(() => challenge.ownerId)).toBe('guest');
    await expect(page.locator('#accountFields')).toBeHidden();
    if (viewport.name === 'desktop') {
      await expect(page.locator('#mobileGameNav')).toBeHidden();
    } else {
      await expect(page.locator('#mobileGameNav')).toBeVisible();
      for (const id of ['showMapBtn', 'showAnswerBtn']) {
        const bounds = await page.locator(`#${id}`).boundingBox();
        expect(bounds.height).toBeGreaterThanOrEqual(44);
      }
    }
    await expectNoPageOverflow(page);
  });
}

test('phone map and answer shortcuts preserve selection and tools while exposing their targets', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openGame(page);
  await enterPractice(page);
  await expect(page.locator('#showMapBtn')).toHaveText('View map');
  await expect(page.locator('#showAnswerBtn')).toHaveText('Answer question');
  expect((await page.locator('#realCsecWorkspace').boundingBox()).height).toBe(490);
  await expect(page.locator('#answerArea .choice')).toHaveCount(4);

  await page.locator('#showAnswerBtn').click();
  await expectTargetBelowNav(page, '.question-card');
  const selectedChoice = page.locator('#answerArea .choice').first();
  const selectedText = await selectedChoice.textContent();
  await selectedChoice.click();
  await expect(selectedChoice).toHaveClass(/selected/);

  await page.locator('#showMapBtn').click();
  await expectTargetBelowNav(page, '#mapCard');
  const ruler = page.locator('#realCsecWorkspace [data-tool="ruler"]');
  await ruler.click();
  await expect(ruler).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#realCsecRuler')).toBeVisible();
  const mapMetrics = await scrollMetrics(page);
  await page.screenshot({ path: testInfo.outputPath('phone-map.png') });

  await page.locator('#showAnswerBtn').click();
  await expectTargetBelowNav(page, '.question-card');
  await expect(page.locator('#answerArea .choice.selected')).toHaveText(selectedText);
  expect(await page.evaluate(() => answer())).toBe(selectedText);
  expect(await page.evaluate(() => mapHuntRealCsec.tools.getState().tools.ruler)).toBe(true);
  await expect(page.locator('#submitBtn')).toBeVisible();
  await expectNoPageOverflow(page);
  await page.screenshot({ path: testInfo.outputPath('phone-answer.png') });
  const metricsPath = testInfo.outputPath('mobile-scroll-metrics.json');
  await fs.writeFile(metricsPath, JSON.stringify({ map: mapMetrics, answer: await scrollMetrics(page) }, null, 2));
  await testInfo.attach('mobile-scroll-metrics', { path: metricsPath, contentType: 'application/json' });
  expect(await page.evaluate(() => window.__entryReadinessInserts)).toEqual([]);
});
