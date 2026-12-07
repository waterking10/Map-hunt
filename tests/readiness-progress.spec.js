const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');

const gameUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const levels = ['third', 'csec', 'real-csec'];
const schoolUser = {
  id: 'dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  email: 'readiness.test@queenscollege.edu.bb',
  user_metadata: { full_name: 'Readiness Student' }
};
const otherUser = {
  id: 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee',
  email: 'readiness.other@queenscollege.edu.bb',
  user_metadata: { full_name: 'Other Student' }
};
const storageKey = (owner, level) => `map-hunt-three-island-v3:${owner}:${level}`;
const legacyKey = owner => `map-hunt-three-island-v2:${owner}`;

function savedChallenge(owner, level, count = 1) {
  const total = level === 'csec' ? 11 : 12;
  return {
    ownerId: owner, level, name: owner === 'guest' ? 'Guest Navigator' : 'Earlier Name',
    className: owner === 'guest' ? '' : 'Earlier Class',
    runs: Array.from({ length: count }, (_, mapId) => ({
      attemptId: `saved-${owner}-${level}-${mapId}`, level, mapId,
      mapName: `Saved ${level} map ${mapId + 1}`, correct: 10 - mapId, total,
      accuracy: (10 - mapId) / total * 100, xp: 1000 - mapId * 100,
      gold: 100 - mapId * 10, treasure: false,
      finishedAt: '2026-12-01T12:00:00.000Z'
    }))
  };
}

async function openGame(page, { user = null, entries = {} } = {}) {
  await page.addInitScript(({ initialUser, initialEntries }) => {
    if (!sessionStorage.getItem('readiness-progress-seeded')) {
      for (const [key, value] of Object.entries(initialEntries)) localStorage.setItem(key, value);
      sessionStorage.setItem('readiness-progress-seeded', 'true');
    }
    let authListener;
    window.__readinessInserts = [];
    window.__emitReadinessAuth = nextUser => authListener?.(
      nextUser ? 'SIGNED_IN' : 'SIGNED_OUT', nextUser ? { user: nextUser } : null
    );
    const client = {
      auth: {
        getSession: async () => ({ data: { session: initialUser ? { user: initialUser } : null }, error: null }),
        onAuthStateChange: callback => {
          authListener = callback;
          return { data: { subscription: { unsubscribe() {} } } };
        },
        signInWithOAuth: async () => ({ data: {}, error: null }),
        signOut: async () => ({ error: null })
      },
      from: () => ({ insert: async payload => {
        window.__readinessInserts.push(payload);
        return { error: null };
      } })
    };
    Object.defineProperty(window, 'supabase', {
      configurable: true, get: () => ({ createClient: () => client }), set() {}
    });
  }, { initialUser: user, initialEntries: entries });
  await page.route('https://**', route => route.abort());
  await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
  if (user) await expect(page.locator('#authStatus')).toContainText(user.email);
}

async function chooseLevel(page, level, { signedIn = false, className = 'Readiness Class' } = {}) {
  await page.locator(`input[name="learningLevel"][value="${level}"]`).check();
  if (signedIn) {
    await page.getByLabel('Class', { exact: true }).fill(className);
    await page.locator('#startBtn').click();
  } else await page.locator('#guestPlayBtn').click();
}

async function enterGame(page, level) {
  await expect(page.locator('#tutorial')).toHaveClass(/active/);
  await page.locator('#beginBtn').click();
  await expect(page.locator('#game')).toHaveClass(/active/);
  if (level !== 'real-csec') {
    await expect(page.locator('#skillPopup')).toBeVisible();
    while (await page.locator('#skillPopup').isVisible()) await page.locator('#nextSkillSlide').click();
  }
}

async function finishBoundary(page) {
  // Geography and answer correctness are covered by full gameplay tests. Exercise the
  // completed-result boundary here so these tests specifically cover persistence.
  await page.evaluate(() => {
    questions.forEach((_, i) => answeredIndices.add(i));
    correct = questions.length;
    xp = correct * 100;
    gold = correct * 10;
    finish();
  });
  await expect(page.locator('#results')).toHaveClass(/active/);
}

async function home(page) {
  await page.locator('#homeFromResults').click();
  await expect(page.locator('#landing')).toHaveClass(/active/);
}

test('guest keeps independent progress in all three levels through switching and reload', async ({ page }) => {
  test.setTimeout(90_000);
  await openGame(page);
  const saved = {};
  for (const level of levels) {
    await chooseLevel(page, level);
    await enterGame(page, level);
    expect(await page.evaluate(() => challenge.runs)).toEqual([]);
    await finishBoundary(page);
    saved[level] = await page.evaluate(() => challenge.runs[0]);
    await home(page);
  }
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('input[name="learningLevel"][value="real-csec"]')).toBeChecked();
  for (const level of levels) {
    await chooseLevel(page, level);
    expect(await page.evaluate(() => challenge.runs)).toEqual([saved[level]]);
    expect(await page.evaluate(() => activeAdventure)).not.toBe(saved[level].mapId);
    // No unfinished answer has been entered, so returning home needs no confirmation.
    await enterGame(page, level);
    await page.locator('#homeFromGame').click();
  }
  for (const level of levels) {
    const stored = await page.evaluate(key => JSON.parse(localStorage.getItem(key)), storageKey('guest', level));
    expect(stored.runs).toEqual([saved[level]]);
  }
  expect(await page.evaluate(() => window.__readinessInserts)).toEqual([]);
});

test('school progress survives class and display-name changes and remains isolated from other owners', async ({ page }) => {
  await openGame(page, { user: schoolUser });
  await chooseLevel(page, 'third', { signedIn: true });
  await enterGame(page, 'third');
  await finishBoundary(page);
  await expect.poll(() => page.evaluate(() => window.__readinessInserts.length)).toBe(1);
  const firstRun = await page.evaluate(() => challenge.runs[0]);
  await home(page);
  await page.evaluate(user => window.__emitReadinessAuth(user), {
    ...schoolUser, user_metadata: { full_name: 'Updated Student Name' }
  });
  await chooseLevel(page, 'third', { signedIn: true, className: 'Updated Class' });
  expect(await page.evaluate(() => challenge.runs)).toEqual([firstRun]);
  expect(await page.evaluate(() => challenge.name)).toBe('Updated Student Name');
  expect(await page.evaluate(() => challenge.className)).toBe('Updated Class');
  await enterGame(page, 'third');
  await page.locator('#homeFromGame').click();
  await page.evaluate(user => window.__emitReadinessAuth(user), otherUser);
  await chooseLevel(page, 'third', { signedIn: true });
  expect(await page.evaluate(() => challenge.ownerId)).toBe(otherUser.id);
  expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  await enterGame(page, 'third');
  await page.locator('#homeFromGame').click();
  await chooseLevel(page, 'third');
  expect(await page.evaluate(() => challenge.ownerId)).toBe('guest');
  expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).runs,
    storageKey(schoolUser.id, 'third'))).toEqual([firstRun]);
});

for (const level of levels) {
  test(`${level} completes exactly three maps and restarts only its own level`, async ({ page }) => {
    test.setTimeout(90_000);
    const otherLevel = levels.find(value => value !== level);
    const untouched = savedChallenge('guest', otherLevel);
    await openGame(page, { entries: { [storageKey('guest', otherLevel)]: JSON.stringify(untouched) } });
    await chooseLevel(page, level);
    const seen = new Set();
    const attemptIds = [];
    for (let i = 0; i < 3; i++) {
      await enterGame(page, level);
      const mapId = await page.evaluate(() => activeAdventure);
      expect(seen.has(mapId)).toBe(false);
      seen.add(mapId);
      await finishBoundary(page);
      expect(await page.evaluate(() => challenge.runs.length)).toBe(i + 1);
      attemptIds.push(await page.evaluate(() => challenge.runs.at(-1).attemptId));
      if (i < 2) await page.locator('#replayBtn').click();
    }
    const completed = await page.evaluate(() => challenge.runs);
    const total = completed.reduce((sum, run) => sum + run.total, 0);
    expect(await page.evaluate(() => nextChallengeMap())).toBeNull();
    await expect(page.locator('#replayBtn')).toBeHidden();
    await expect(page.locator('#restartPracticeBtn')).toBeVisible();
    await home(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await chooseLevel(page, level);
    await expect(page.locator('#results')).toHaveClass(/active/);
    await expect(page.locator('#finalScore')).toHaveText(`${total}/${total}`);
    await expect(page.locator('#accuracy')).toHaveText('100%');
    await expect(page.locator('#finalXp')).toHaveText(String(total * 100));
    await expect(page.locator('#finalGold')).toHaveText(String(total * 10));
    expect(await page.evaluate(() => challenge.runs)).toEqual(completed);
    expect(await page.evaluate(() => nextChallengeMap())).toBeNull();
    await page.locator('#restartPracticeBtn').click();
    await enterGame(page, level);
    expect(await page.evaluate(() => challenge.runs)).toEqual([]);
    expect(await page.evaluate(() => ({ correct, xp, gold }))).toEqual({ correct: 0, xp: 0, gold: 0 });
    if (level === 'real-csec') {
      expect(await page.evaluate(() => mapHuntRealCsec.tools.getState().tools))
        .toEqual({ ruler: false, protractor: false, grid: false, legend: false });
    }
    await finishBoundary(page);
    expect(attemptIds).not.toContain(await page.evaluate(() => challenge.runs[0].attemptId));
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)),
      storageKey('guest', otherLevel))).toEqual(untouched);
    expect(await page.evaluate(() => window.__readinessInserts)).toEqual([]);
  });

  test(`${level} restores completed school totals without submitting a stale result`, async ({ page }) => {
    const saved = savedChallenge(schoolUser.id, level, 3);
    await openGame(page, { user: schoolUser, entries: {
      [storageKey(schoolUser.id, level)]: JSON.stringify(saved)
    } });
    await chooseLevel(page, level, { signedIn: true });
    await expect(page.locator('#results')).toHaveClass(/active/);
    const total = saved.runs.reduce((sum, run) => sum + run.total, 0);
    await expect(page.locator('#finalScore')).toHaveText(`27/${total}`);
    await expect(page.locator('#finalXp')).toHaveText('2700');
    await expect(page.locator('#finalGold')).toHaveText('270');
    await expect(page.locator('#retrySaveBtn')).toBeHidden();
    expect(await page.evaluate(() => window.__readinessInserts)).toEqual([]);
    await home(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await chooseLevel(page, level, { signedIn: true });
    await expect(page.locator('#results')).toHaveClass(/active/);
    expect(await page.evaluate(() => window.__readinessInserts)).toEqual([]);
  });
}

for (const owner of ['guest', schoolUser.id]) {
  test(`${owner === 'guest' ? 'guest' : 'school'} owner-scoped v2 data migrates only to its declared level`, async ({ page }) => {
    const legacy = savedChallenge(owner, 'csec');
    await openGame(page, { user: owner === 'guest' ? null : schoolUser, entries: {
      [legacyKey(owner)]: JSON.stringify(legacy)
    } });
    await expect(page.locator('input[name="learningLevel"][value="csec"]')).toBeChecked();
    await chooseLevel(page, 'csec', { signedIn: owner !== 'guest' });
    expect(await page.evaluate(() => challenge.runs)).toEqual(legacy.runs);
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).runs,
      storageKey(owner, 'csec'))).toEqual(legacy.runs);
    await enterGame(page, 'csec');
    await page.locator('#homeFromGame').click();
    await chooseLevel(page, 'third', { signedIn: owner !== 'guest' });
    expect(await page.evaluate(() => challenge.runs)).toEqual([]);
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).runs,
      storageKey(owner, 'csec'))).toEqual(legacy.runs);
  });
}

for (const invalid of [
  { label: 'malformed JSON', value: '{broken' },
  { label: 'a different owner', value: JSON.stringify(savedChallenge(otherUser.id, 'third')) },
  { label: 'an unknown level', value: JSON.stringify({ ...savedChallenge('guest', 'third'), level: 'unknown' }) },
  { label: 'missing runs', value: JSON.stringify({ ownerId: 'guest', level: 'third' }) }
]) {
  test(`legacy data with ${invalid.label} is not adopted`, async ({ page }) => {
    await openGame(page, { entries: { [legacyKey('guest')]: invalid.value } });
    await chooseLevel(page, 'third');
    expect(await page.evaluate(() => challenge.ownerId)).toBe('guest');
    expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  });
}

test('unowned v1 records are never adopted by guest or a school account', async ({ page }) => {
  const legacy = { name: 'Earlier Student', className: 'Private Class', level: 'third', runs: [{ mapId: 0 }] };
  await openGame(page, { user: schoolUser, entries: {
    'map-hunt-three-island-v1': JSON.stringify(legacy)
  } });
  await chooseLevel(page, 'third', { signedIn: true });
  expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  await enterGame(page, 'third');
  await page.locator('#homeFromGame').click();
  await chooseLevel(page, 'third');
  expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('map-hunt-three-island-v1')))).toEqual(legacy);
});

test('an explicit empty restart survives reload without resurrecting v2 legacy progress', async ({ page }) => {
  const legacy = savedChallenge('guest', 'csec', 3);
  await openGame(page, { entries: { [legacyKey('guest')]: JSON.stringify(legacy) } });
  await chooseLevel(page, 'csec');
  await expect(page.locator('#results')).toHaveClass(/active/);
  await page.locator('#restartPracticeBtn').click();
  await expect(page.locator('#tutorial')).toHaveClass(/active/);
  expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await chooseLevel(page, 'csec');
  await expect(page.locator('#tutorial')).toHaveClass(/active/);
  expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).runs,
    storageKey('guest', 'csec'))).toEqual([]);
});

for (const scenario of [
  { format: 'v2', level: 'third', invalidMapId: 6 },
  { format: 'v3', level: 'real-csec', invalidMapId: 3 }
]) {
  test(`${scenario.format} discards malformed saved runs while preserving valid progress`, async ({ page }) => {
    const saved = savedChallenge('guest', scenario.level, 2);
    // Older owned records can omit the run-level field; the challenge envelope
    // still supplies its level. Keep that valid compatibility case intact.
    delete saved.runs[1].level;
    const validRuns = structuredClone(saved.runs);
    const base = { ...saved.runs[0], mapId: 2 };
    saved.runs.push(
      null, 'broken run', {},
      { ...base, mapId: scenario.invalidMapId },
      { ...base, mapId: -1 },
      { ...base, mapId: 1.5 },
      { ...base, level: 'csec' },
      { ...base, mapName: { unexpected: 'object' } },
      { ...base, correct: base.total + 1 },
      { ...base, correct: -1 },
      { ...base, correct: 1.5 },
      { ...base, total: 0 },
      { ...base, total: 12.5 },
      { ...base, accuracy: 101 },
      { ...base, accuracy: -1 },
      { ...base, accuracy: '100' },
      { ...base, accuracy: null }
    );
    const sourceKey = scenario.format === 'v2' ? legacyKey('guest') : storageKey('guest', scenario.level);
    await openGame(page, { entries: { [sourceKey]: JSON.stringify(saved) } });
    await chooseLevel(page, scenario.level);
    expect(await page.evaluate(() => challenge.runs)).toEqual(validRuns);
    expect(await page.evaluate(() => uniqueRuns().length)).toBe(2);
    expect(validRuns.map(run => run.mapId)).not.toContain(await page.evaluate(() => activeAdventure));
    expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).runs,
      storageKey('guest', scenario.level))).toEqual(validRuns);
    await enterGame(page, scenario.level);
    await finishBoundary(page);
    expect(await page.evaluate(() => challenge.runs.length)).toBe(3);
    expect(await page.evaluate(() => nextChallengeMap())).toBeNull();
    await home(page);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await chooseLevel(page, scenario.level);
    await expect(page.locator('#results')).toHaveClass(/active/);
    expect(await page.evaluate(() => challenge.runs.slice(0, 2))).toEqual(validRuns);
    expect(await page.evaluate(() => challenge.runs.length)).toBe(3);
    if (scenario.format === 'v2') {
      expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)), sourceKey)).toEqual(saved);
    }
    expect(await page.evaluate(() => window.__readinessInserts)).toEqual([]);
  });
}
