const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');
const { CASES } = require('./fixtures/real-csec-cases');

const gameUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const schoolUser = { id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', email: 'csec.test@queenscollege.edu.bb', user_metadata: { full_name: 'CSEC Test Student' } };
const toolButton = (page, tool) => page.locator(`#realCsecWorkspace [data-tool="${tool}"]`);

async function openPractice(page, { mapIndex = 0, signedIn = false } = {}) {
  await page.addInitScript(user => {
    window.__realCsecInserts = [];
    const client = {
      auth: {
        getSession: async () => ({ data: { session: user ? { user } : null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signInWithOAuth: async () => ({ data: {}, error: null }), signOut: async () => ({ error: null })
      },
      from: () => ({ insert: async payload => { window.__realCsecInserts.push(payload); return { error: null }; } })
    };
    Object.defineProperty(window, 'supabase', { configurable: true, get: () => ({ createClient: () => client }), set() {} });
  }, signedIn ? schoolUser : null);
  await page.route('https://**', route => route.abort());
  await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
  if (signedIn) await expect(page.locator('#authStatus')).toContainText(schoolUser.email);
  await page.evaluate(selected => { Math.random = () => (selected + 0.1) / 3; }, mapIndex);
  await page.locator('input[name="learningLevel"][value="real-csec"]').check();
  if (signedIn) {
    await page.getByLabel('Class', { exact: true }).fill('CSEC Practice Class');
    await page.locator('#startBtn').click();
  } else await page.locator('#guestPlayBtn').click();
  await expect(page.locator('#tutorial')).toHaveClass(/active/);
  await page.locator('#beginBtn').click();
  await expect(page.locator('#game')).toHaveClass(/active/);
  await expect(page.locator('#realCsecWorkspace')).toBeVisible();
  await expect.poll(() => page.evaluate(() => mapHuntRealCsec.sheet?.id)).toBe(CASES[mapIndex].id);
}

async function state(page) { return page.evaluate(() => mapHuntRealCsec.tools.getState()); }
async function jump(page, questionIndex) {
  await page.locator('#questionJump button').nth(questionIndex).click();
  await expect(page.locator('#questionJump button').nth(questionIndex)).toHaveClass(/active/);
}
async function screenPoint(page, point) {
  return page.locator('#realCsecMap').evaluate((map, p) => {
    const screen = new DOMPoint(p.x, p.y).matrixTransform(map.getScreenCTM());
    return { x: screen.x, y: screen.y };
  }, point);
}
async function finishBoundary(page) {
  await page.evaluate(() => { questions.forEach((_, i) => answeredIndices.add(i)); correct = questions.length; xp = correct * 100; gold = xp; finish(); });
  await expect(page.locator('#results')).toHaveClass(/active/);
}
async function ratioMeasurement(page, scenario) {
  return page.evaluate(({ a, b }) => {
    const image = document.querySelector('#realCsecMap image');
    const ruler = document.querySelector('#realCsecRuler');
    const st = mapHuntRealCsec.tools.getState();
    const start = new DOMPoint(a.x, a.y).matrixTransform(image.getScreenCTM());
    const end = new DOMPoint(b.x, b.y).matrixTransform(image.getScreenCTM());
    const zero = new DOMPoint(0, 0).matrixTransform(ruler.getScreenCTM());
    const last = new DOMPoint(st.ruler.length, 0).matrixTransform(ruler.getScreenCTM());
    const rulerKm = st.ruler.length / 100;
    return Math.hypot(end.x - start.x, end.y - start.y) / Math.hypot(last.x - zero.x, last.y - zero.y) * rulerKm;
  }, scenario);
}

for (const viewport of [{ name: 'desktop', width: 1280, height: 900 }, { name: 'phone', width: 390, height: 844 }]) {
  test(`${viewport.name} Real CSEC tools stay student-controlled and show an actual selected map square`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openPractice(page);
    await page.waitForTimeout(150); // Existing automatic lessons are scheduled after render.
    expect((await state(page)).tools).toEqual({ ruler: false, protractor: false, grid: false, legend: false });
    await expect(page.locator('#skillPopup')).not.toHaveClass(/show/);
    await expect(page.locator('#gridSelectBanner')).not.toHaveClass(/show/);
    await expect(page.locator('.map-svg')).toBeHidden();
    await expect(page.locator('#protractor')).toBeHidden();
    await expect(page.locator('#realMapTransition')).not.toHaveClass(/show/);
    expect(await page.evaluate(() => questions.every(q => q.topo && q.realCsec))).toBe(true);
    for (const tool of ['ruler', 'protractor', 'grid']) await toolButton(page, tool).click();
    await jump(page, 3);
    expect((await state(page)).tools).toMatchObject({ ruler: true, protractor: true, grid: true });
    await expect(page.locator('#realCsecQuestionPoints circle')).toHaveCount(0);
    await toolButton(page, 'ruler').click();
    await toolButton(page, 'protractor').click();
    await page.evaluate(() => mapHuntRealCsec.tools.focusRegion({ x: 7500, y: -1600, width: 100, height: 100, world: true }));
    // This arbitrary square is not the assessed feature's square; it must still open.
    await page.locator('#realCsecGridCells [data-square="75 15"]').click();
    await expect(page.locator('#realCsecGridPanel')).toBeVisible();
    expect((await state(page)).selectedSquare).toEqual({ e: 75, n: 15 });
    expect(await page.evaluate(() => document.querySelector('#realCsecGridSvg image').getAttribute('href') === document.querySelector('#realCsecMap image').getAttribute('href'))).toBe(true);
    await expect(page.locator('#realCsecGridSvg text')).toHaveCount(22);
    const fontPixels = await page.locator('#realCsecGridSvg text').first().evaluate(el => Number(el.getAttribute('font-size')) * Math.abs(el.getScreenCTM().a));
    expect(fontPixels).toBeGreaterThanOrEqual(11);
    await toolButton(page, 'grid').click();
    await expect(page.locator('#realCsecGridPanel')).toBeHidden();
    await toolButton(page, 'grid').click();
    await page.locator('#realCsecGridCells [data-square="75 15"]').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    expect((await state(page)).selectedSquare).toEqual({ e: 76, n: 15 });
    await page.keyboard.press('Escape');
    await expect(page.locator('#realCsecGridPanel')).toBeHidden();
    await toolButton(page, 'grid').click();
    for (const tool of ['ruler', 'protractor', 'grid', 'legend']) await expect(toolButton(page, tool)).toHaveAttribute('aria-pressed', 'false');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    for (const button of await page.locator('#realCsecWorkspace button').all()) {
      if (!await button.isVisible()) continue;
      expect((await button.boundingBox()).height).toBeGreaterThanOrEqual(44);
    }
  });
}

for (const scenario of CASES) {
  test(`${scenario.id} ruler follows the verified grid after zoom, pan and phone resize`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await openPractice(page, { mapIndex: scenario.mapIndex });
    const references = await page.evaluate(({ a, b }) => {
      const first = RealCsecTools.pixelToWorld(mapHuntRealCsec.sheet, a), second = RealCsecTools.pixelToWorld(mapHuntRealCsec.sheet, b);
      return { four: String(Math.floor(first.e)).padStart(2, '0') + String(Math.floor(first.n)).padStart(2, '0'), six: String(Math.round(second.e * 10)).padStart(3, '0') + String(Math.round(second.n * 10)).padStart(3, '0') };
    }, scenario);
    expect(references).toEqual({ four: scenario.answers[2][1], six: scenario.answers[3][1] });
    await toolButton(page, 'ruler').click();
    const initial = await ratioMeasurement(page, scenario);
    expect(initial).toBeCloseTo(scenario.distanceKm, 4);
    const ruler = (await state(page)).ruler;
    expect(ruler.cmWorld).toBe(scenario.printedScale === null ? null : scenario.printedScale / 1000);
    expect(ruler.unit).toBe(scenario.printedScale === null ? 'km' : 'cm');
    expect(ruler.length / 100).toBeGreaterThanOrEqual(scenario.distanceKm);
    if (scenario.id === 'speightstown') expect(ruler.count).toBe(40);
    if (scenario.printedScale === null) await expect(page.locator('#realCsecRulerBody')).toContainText('1 km grid');
    const mapView = (await state(page)).view;
    await toolButton(page, 'legend').click();
    const legendPixelScale = await page.locator('#realCsecMap image').evaluate(image => { const matrix = image.getScreenCTM(); return Math.hypot(matrix.a, matrix.b); });
    expect(legendPixelScale).toBeGreaterThan(0.55);
    await toolButton(page, 'legend').click();
    expect((await state(page)).view).toEqual(mapView);
    await page.locator('#realCsecWorkspace [data-action="zoom-in"]').click();
    await page.locator('#realCsecWorkspace [data-action="zoom-in"]').click();
    expect(await ratioMeasurement(page, scenario)).toBeCloseTo(initial, 6);
    await page.locator('#realCsecMap').focus();
    await page.keyboard.press('ArrowRight');
    expect(await ratioMeasurement(page, scenario)).toBeCloseTo(initial, 6);
    const beforePan = await state(page), bounds = await page.locator('#realCsecMap').boundingBox();
    await page.mouse.move(bounds.x + bounds.width * 0.85, bounds.y + bounds.height * 0.85);
    await page.mouse.down();
    await page.mouse.move(bounds.x + bounds.width * 0.85 - 40, bounds.y + bounds.height * 0.85 - 25, { steps: 4 });
    await page.mouse.up();
    expect((await state(page)).view.x).not.toBe(beforePan.view.x);
    expect((await state(page)).ruler).toEqual(beforePan.ruler);
    expect(await ratioMeasurement(page, scenario)).toBeCloseTo(initial, 6);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(async () => ratioMeasurement(page, scenario)).toBeCloseTo(initial, 6);
    const north = await page.evaluate(({ origin, north }) => {
      const image = document.querySelector('#realCsecMap image'), matrix = image.getScreenCTM();
      const p = new DOMPoint(origin.x, origin.y).matrixTransform(matrix), q = new DOMPoint(north.x, north.y).matrixTransform(matrix);
      return { dx: q.x - p.x, dy: q.y - p.y };
    }, scenario);
    expect(Math.abs(north.dx)).toBeLessThan(0.01);
    expect(north.dy).toBeLessThan(0);
  });
}

test('mouse and keyboard can move and rotate topographic instruments without moving the map', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await openPractice(page);
  await toolButton(page, 'ruler').click();
  const before = await state(page);
  const body = await screenPoint(page, { x: before.ruler.x + before.ruler.cmWorld, y: before.ruler.y + 8 });
  await page.mouse.move(body.x, body.y); await page.mouse.down(); await page.mouse.move(body.x + 80, body.y - 35, { steps: 4 }); await page.mouse.up();
  const moved = await state(page);
  expect(moved.ruler.x).not.toBe(before.ruler.x);
  expect(moved.view).toEqual(before.view);
  const handleBox = await page.locator('#realCsecRulerRotateHit').boundingBox();
  const start = { x: handleBox.x + handleBox.width / 2, y: handleBox.y + handleBox.height / 2 };
  const origin = await screenPoint(page, moved.ruler);
  const target = { x: origin.x - (start.y - origin.y), y: origin.y + (start.x - origin.x) };
  await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(target.x, target.y, { steps: 6 }); await page.mouse.up();
  expect((await state(page)).ruler.angle).toBe(90);
  await page.locator('#realCsecRulerRotate').focus(); await page.keyboard.press('ArrowRight');
  expect((await state(page)).ruler.angle).toBe(91);
  await toolButton(page, 'ruler').click(); await toolButton(page, 'protractor').click();
  const pro = (await state(page)).protractor;
  const bodyStart = await screenPoint(page, { x: pro.x, y: pro.y + pro.radius * 0.45 });
  await page.mouse.move(bodyStart.x, bodyStart.y); await page.mouse.down(); await page.mouse.move(bodyStart.x + 35, bodyStart.y + 20, { steps: 4 }); await page.mouse.up();
  expect((await state(page)).protractor.x).not.toBe(pro.x);
  await page.locator('#realCsecBearingRay').focus(); await page.keyboard.press('End'); await page.keyboard.press('ArrowRight');
  expect((await state(page)).protractor.angle).toBe(0);
  await page.keyboard.press('ArrowRight'); expect((await state(page)).protractor.angle).toBe(1);
});

test.describe('touch topographic protractor', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  test('supports one-degree dragging, cancellation and a fresh gesture without scrolling', async ({ page }) => {
    await openPractice(page);
    await toolButton(page, 'protractor').tap();
    await page.locator('#realCsecMap').scrollIntoViewIfNeeded();
    const session = await page.context().newCDPSession(page);
    const pointAt = async angle => {
      const pro = (await state(page)).protractor, radians = (angle - 90) * Math.PI / 180;
      return screenPoint(page, { x: pro.x + Math.cos(radians) * pro.radius, y: pro.y + Math.sin(radians) * pro.radius });
    };
    const touch = async (type, angle) => session.send('Input.dispatchTouchEvent', { type, touchPoints: angle === undefined ? [] : [{ ...(await pointAt(angle)), radiusX: 2, radiusY: 2 }] });
    const scrollY = await page.evaluate(() => window.scrollY);
    await touch('touchStart', 0); await touch('touchMove', 1); await touch('touchEnd');
    expect((await state(page)).protractor.angle).toBe(1);
    await touch('touchStart', 1); await touch('touchMove', 90); await touch('touchCancel');
    expect((await state(page)).protractor.angle).toBe(90);
    await touch('touchStart', 90); await touch('touchMove', 91); await touch('touchEnd');
    expect((await state(page)).protractor.angle).toBe(91);
    expect(await page.evaluate(() => window.scrollY)).toBe(scrollY);
    await session.detach();
  });
});

for (const scenario of CASES) {
  test(`guest completes all independently verified ${scenario.id} CSEC questions`, async ({ page }) => {
    test.setTimeout(150_000);
    await openPractice(page, { mapIndex: scenario.mapIndex });
    expect(await page.evaluate(() => questions.length)).toBe(12);
    for (let i = 0; i < scenario.answers.length; i++) {
      const [id, answer] = scenario.answers[i];
      await expect.poll(() => page.evaluate(() => questions[index].id)).toBe(`${scenario.id}-${id}`);
      const type = await page.evaluate(() => questions[index].type);
      if (type === 'choice') await page.getByRole('button', { name: answer, exact: true }).click();
      else await page.locator('#answerInput').fill(answer);
      await page.locator('#submitBtn').click();
      await expect(page.locator('#feedback')).toHaveClass(/good/);
      expect(await page.evaluate(() => correct)).toBe(i + 1);
      expect(Object.values((await state(page)).tools).some(Boolean)).toBe(false);
      if (i < scenario.answers.length - 1) await expect(page.locator('#questionJump button').nth(i + 1)).toHaveClass(/active/);
    }
    await expect(page.locator('#results')).toHaveClass(/active/);
    await expect(page.locator('#finalScore')).toHaveText('12/12');
    await expect(page.locator('#finalXp')).toHaveText('1200');
    await expect(page.locator('#outcomeTitle')).toHaveText('Practice Complete');
    await expect(page.locator('#saveStatus')).toContainText('Guest');
    expect(await page.evaluate(() => window.__realCsecInserts)).toEqual([]);
    expect(await page.evaluate(() => challenge.runs[0].mapName)).toBe(`Real CSEC Practice — ${scenario.name}`);
  });
}

test('guest practice records three distinct sheets, resets tools on a new map and survives reload', async ({ page }) => {
  test.setTimeout(90_000);
  await openPractice(page);
  const seen = new Set();
  for (let run = 0; run < 3; run++) {
    expect(Object.values((await state(page)).tools).some(Boolean)).toBe(false);
    seen.add(await page.evaluate(() => mapHuntRealCsec.sheet.id));
    await toolButton(page, 'ruler').click();
    await finishBoundary(page);
    if (run < 2) { await page.locator('#replayBtn').click(); await page.locator('#beginBtn').click(); }
  }
  expect(seen.size).toBe(3);
  await expect(page.locator('#challengeSummary')).toContainText('Three-Sheet Practice — 3/3');
  await expect(page.locator('#replayBtn')).toBeHidden();
  expect(await page.evaluate(() => window.__realCsecInserts)).toEqual([]);
  await page.locator('#homeFromResults').click();
  await expect(page.locator('input[name="learningLevel"][value="real-csec"]')).toBeChecked();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('input[name="learningLevel"][value="real-csec"]')).toBeChecked();
  await page.locator('#guestPlayBtn').click();
  await expect(page.locator('#results')).toHaveClass(/active/);
  await expect(page.locator('#challengeSummary')).toContainText('Three-Sheet Practice — 3/3');
  await expect(page.locator('#finalScore')).toHaveText('36/36');
  await expect(page.locator('#finalXp')).toHaveText('3600');
  await expect(page.locator('#restartRealCsecBtn')).toBeVisible();
  await page.locator('#restartRealCsecBtn').click();
  await expect(page.locator('#tutorial')).toHaveClass(/active/);
  await page.locator('#beginBtn').click();
  await expect(page.locator('#realCsecWorkspace')).toBeVisible();
  expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  expect(await page.evaluate(() => questions.length)).toBe(12);
  expect(Object.values((await state(page)).tools).some(Boolean)).toBe(false);
  expect(await page.evaluate(() => window.__realCsecInserts)).toEqual([]);
});

test('signed-in practice submits the CSEC curriculum level with an explicit practice map name', async ({ page }) => {
  await openPractice(page, { signedIn: true });
  await finishBoundary(page);
  await expect.poll(() => page.evaluate(() => window.__realCsecInserts.length)).toBe(1);
  expect(await page.evaluate(() => window.__realCsecInserts[0])).toMatchObject({ learning_level: 'csec', map_name: 'Real CSEC Practice — Dominica — Marigot', user_id: schoolUser.id, score: 12, total_questions: 12, score_verification: 'unverified_client' });
  expect(await page.evaluate(() => challenge.level)).toBe('real-csec');
});

test('CSEC grading rejects reversed bearings and out-of-tolerance measurements', async ({ page }) => {
  await openPractice(page);
  await jump(page, 4);
  await page.locator('#answerInput').fill('3.06'); // 2.97 km reference + 0.09 exceeds ±0.08.
  await page.locator('#answerInput').press('Enter');
  await expect(page.locator('#feedback')).toHaveClass(/bad/);
  expect(await page.evaluate(() => correct)).toBe(0);
  await page.locator('#answerInput').fill('3.04');
  await page.locator('#answerInput').press('Enter');
  await expect(page.locator('#feedback')).toHaveClass(/good/);
  await expect(page.locator('#questionJump button').nth(5)).toHaveClass(/active/);
  await page.locator('#answerInput').fill('149'); // A→B is the reverse of the requested B→A.
  await page.locator('#answerInput').press('Enter');
  await expect(page.locator('#feedback')).toHaveClass(/bad/);
  await page.locator('#answerInput').fill('329');
  await page.locator('#answerInput').press('Enter');
  await expect(page.locator('#feedback')).toHaveClass(/good/);
  await expect(page.locator('#questionJump button').nth(6)).toHaveClass(/active/);
  await page.locator('#answerInput').fill('1:71.1'); // Reference1:68 permits ±3, not ±3.1.
  await page.locator('#answerInput').press('Enter');
  await expect(page.locator('#feedback')).toHaveClass(/bad/);
  await page.locator('#answerInput').fill('1:70.9');
  await page.locator('#answerInput').press('Enter');
  await expect(page.locator('#feedback')).toHaveClass(/good/);
  expect(await page.evaluate(() => correct)).toBe(3);
  const edges = await page.evaluate(() => ({
    acrossNorth: acceptsRealCsecAnswer({ type: 'bearing', answer: 359, tolerance: 5 }, '001'),
    fullCircle: acceptsRealCsecAnswer({ type: 'bearing', answer: 0, tolerance: 5 }, '360'),
    beyondCircle: acceptsRealCsecAnswer({ type: 'bearing', answer: 0, tolerance: 5 }, '361'),
    invalidDistance: acceptsRealCsecAnswer({ type: 'distance', answer: 2.97, tolerance: 0.08 }, 'NaN'),
    infiniteDistance: acceptsRealCsecAnswer({ type: 'distance', answer: 2.97, tolerance: 0.08 }, 'Infinity'),
    invalidGradient: acceptsRealCsecAnswer({ type: 'gradient', answer: 68, tolerance: 3 }, '1:NaN')
  }));
  expect(edges).toEqual({ acrossNorth: true, fullCircle: true, beyondCircle: false, invalidDistance: false, infiniteDistance: false, invalidGradient: false });
});
