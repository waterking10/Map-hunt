const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');

const gameUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const guestStorageKey = 'map-hunt-three-island-v3:guest:third';
const schoolUser = {
  id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
  email: 'guest.test@queenscollege.edu.bb',
  user_metadata: { full_name: 'School Student' }
};
const otherUser = {
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  email: 'other.test@queenscollege.edu.bb',
  user_metadata: { full_name: 'Other Student' }
};

async function openGame(page, { user = null, sdk = true, legacy = null, sessionError = false, delayInsert = false } = {}) {
  await page.addInitScript(({ initialUser, hasSdk, legacyChallenge, failSession, holdInsert }) => {
    if (legacyChallenge && !localStorage.getItem('map-hunt-three-island-v1')) {
      localStorage.setItem('map-hunt-three-island-v1', JSON.stringify(legacyChallenge));
    }
    let listener;
    window.__guestTestInserts = [];
    window.__guestTestOAuthCalls = [];
    window.__emitTestAuth = nextUser => listener?.(
      nextUser ? 'SIGNED_IN' : 'SIGNED_OUT', nextUser ? { user: nextUser } : null
    );
    const client = {
      auth: {
        getSession: async () => ({
          data: { session: initialUser ? { user: initialUser } : null },
          error: failSession ? { message: 'Session lookup failed' } : null
        }),
        onAuthStateChange: callback => {
          listener = callback;
          return { data: { subscription: { unsubscribe() {} } } };
        },
        signInWithOAuth: async options => {
          window.__guestTestOAuthCalls.push(options);
          return { data: {}, error: null };
        },
        signOut: async () => ({ error: null })
      },
      from: () => ({ insert: async payload => {
        window.__guestTestInserts.push(payload);
        if (holdInsert) return new Promise(resolve => {
          window.__resolveTestInsert = message => resolve({ error: message ? { message } : null });
        });
        return { error: null };
      } })
    };
    Object.defineProperty(window, 'supabase', {
      configurable: true,
      get: () => hasSdk ? { createClient: () => client } : undefined,
      set() {}
    });
  }, { initialUser: user, hasSdk: sdk, legacyChallenge: legacy, failSession: sessionError, holdInsert: delayInsert });
  await page.route('https://**', route => route.abort());
  await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
  if (user) await expect(page.locator('#authStatus')).toContainText(`Signed in as ${user.email}`);
}

async function dismissLessons(page) {
  const popup = page.locator('#skillPopup');
  while (await popup.isVisible()) await page.locator('#nextSkillSlide').click();
}

async function enterExpedition(page) {
  await page.getByRole('button', { name: 'Begin Expedition' }).click();
  await expect(page.locator('#game')).toHaveClass(/active/);
  // The first lesson opens after render's delay. Wait for it before attempting gameplay or Home.
  await expect(page.locator('#skillPopup')).toBeVisible();
  await dismissLessons(page);
}

async function beginGuest(page, level = 'third') {
  await page.locator(`input[name="learningLevel"][value="${level}"]`).check();
  await page.getByRole('button', { name: 'Play as guest', exact: true }).click();
  await expect(page.locator('#guestPlayBtn')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#authStatus')).toContainText('Playing as a guest');
  await expect(page.locator('#accountFields')).toBeHidden();
  await expect(page.locator('#tutorial')).toHaveClass(/active/);
  await enterExpedition(page);
}

async function completeIsland(page) {
  await dismissLessons(page);
  // Result-boundary fixture: geography answer/scoring paths have their own full playthrough tests.
  await page.evaluate(() => {
    questions.forEach((_, questionIndex) => answeredIndices.add(questionIndex));
    correct = questions.length;
    finish();
  });
  await expect(page.locator('#results')).toHaveClass(/active/);
}

for (const viewport of [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'phone', width: 390, height: 844 }
]) {
  for (const level of ['third', 'csec']) {
    test(`${viewport.name} guest can answer a ${level} question without an account or class`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await openGame(page, { sdk: false });
      await beginGuest(page, level);
      expect(await page.evaluate(() => challenge.ownerId)).toBe('guest');
      expect(await page.evaluate(() => learningLevel)).toBe(level);
      expect(await page.evaluate(() => questions.length)).toBeGreaterThan(0);

      const answer = await page.evaluate(() => String(questions[index].answer));
      await page.locator('#answerInput').fill(answer);
      await page.getByRole('button', { name: 'Submit Answer', exact: true }).click();
      await expect.poll(() => page.evaluate(() => correct)).toBe(1);
      expect(await page.evaluate(() => window.__guestTestInserts)).toEqual([]);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    });
  }
}

test('signed-in students can play as guests without uploading results, then return to their account', async ({ page }) => {
  await openGame(page, { user: schoolUser });
  await beginGuest(page);
  await completeIsland(page);
  await expect(page.locator('#saveStatus')).toContainText(/device|guest/i);
  await expect(page.locator('#challengeSummary')).toContainText(/guest/i);
  expect(await page.evaluate(() => window.__guestTestInserts)).toEqual([]);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).runs.length, guestStorageKey)).toBe(1);

  await page.locator('#homeFromResults').click();
  await page.locator('#googleSignInBtn').click();
  await expect(page.locator('#accountFields')).toBeVisible();
  await expect(page.locator('#authStatus')).toContainText(`Signed in as ${schoolUser.email}`);
  expect(await page.evaluate(() => window.__guestTestOAuthCalls)).toEqual([]);
  await page.getByLabel('Class', { exact: true }).fill('Test Class');
  await page.getByRole('button', { name: 'Start Adventure' }).click();
  await enterExpedition(page);
  expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  expect(await page.evaluate(() => challenge.ownerId)).toBe(schoolUser.id);
  await completeIsland(page);
  await expect.poll(() => page.evaluate(() => window.__guestTestInserts.length)).toBe(1);
  expect(await page.evaluate(() => window.__guestTestInserts[0].user_id)).toBe(schoolUser.id);
  expect(await page.evaluate(key => JSON.parse(localStorage.getItem(key)).runs.length, guestStorageKey)).toBe(1);
});

test('guest progress survives reload without adopting legacy student records', async ({ page }) => {
  const legacy = {
    name: 'Earlier Student', className: 'Private Class', level: 'third',
    runs: [{ mapId: 0, correct: 12, total: 12 }]
  };
  await openGame(page, { sdk: false, legacy });
  await beginGuest(page);
  expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  await completeIsland(page);
  const firstMap = await page.evaluate(() => challenge.runs[0].mapId);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#guestPlayBtn').click();
  expect(await page.evaluate(() => challenge.runs.length)).toBe(1);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('map-hunt-three-island-v1')))).toEqual(legacy);
  await enterExpedition(page);
  expect(await page.evaluate(() => activeAdventure)).not.toBe(firstMap);
  expect(await page.evaluate(() => window.__guestTestInserts)).toEqual([]);
});

test('an account change during an island cannot upload the previous account result', async ({ page }) => {
  await openGame(page, { user: schoolUser });
  await page.getByLabel('Class', { exact: true }).fill('Test Class');
  await page.getByRole('button', { name: 'Start Adventure' }).click();
  await enterExpedition(page);
  expect(await page.evaluate(() => challenge.ownerId)).toBe(schoolUser.id);
  await page.evaluate(user => window.__emitTestAuth(user), otherUser);
  await completeIsland(page);
  await expect(page.locator('#saveStatus')).toContainText(/account|sign in|device|record/i);
  expect(await page.evaluate(() => window.__guestTestInserts)).toEqual([]);

  await page.locator('#homeFromResults').click();
  await expect(page.locator('#authStatus')).toContainText(`Signed in as ${otherUser.email}`);
  await page.getByLabel('Class', { exact: true }).fill('Other Class');
  await page.getByRole('button', { name: 'Start Adventure' }).click();
  await enterExpedition(page);
  expect(await page.evaluate(() => challenge.ownerId)).toBe(otherUser.id);
  expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  await completeIsland(page);
  await expect.poll(() => page.evaluate(() => window.__guestTestInserts.length)).toBe(1);
  expect(await page.evaluate(() => window.__guestTestInserts[0].user_id)).toBe(otherUser.id);
});

test('signing in during guest gameplay never converts its results to account submissions', async ({ page }) => {
  await openGame(page);
  await beginGuest(page);
  await page.evaluate(user => window.__emitTestAuth(user), schoolUser);
  expect(await page.evaluate(() => challenge.ownerId)).toBe('guest');
  await completeIsland(page);
  await expect(page.locator('#saveStatus')).toContainText(/device|guest/i);
  expect(await page.evaluate(() => window.__guestTestInserts)).toEqual([]);
});

test('a returned sign-in service error does not prevent guest play', async ({ page }) => {
  await openGame(page, { sessionError: true });
  await expect(page.locator('#authStatus')).toContainText('Could not check sign-in');
  await beginGuest(page);
  await completeIsland(page);
  await expect(page.locator('#saveStatus')).toContainText(/device|guest/i);
  expect(await page.evaluate(() => window.__guestTestInserts)).toEqual([]);
});

test('CSEC guest progress continues after returning home and reloading', async ({ page }) => {
  await openGame(page, { sdk: false });
  await beginGuest(page, 'csec');
  await completeIsland(page);
  const completedMap = await page.evaluate(() => challenge.runs[0].mapId);
  await page.locator('#homeFromResults').click();
  await expect(page.locator('input[name="learningLevel"][value="csec"]')).toBeChecked();
  await page.locator('#guestPlayBtn').click();
  expect(await page.evaluate(() => learningLevel)).toBe('csec');
  expect(await page.evaluate(() => challenge.runs.length)).toBe(1);
  expect(await page.evaluate(() => activeAdventure)).not.toBe(completedMap);

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('input[name="learningLevel"][value="csec"]')).toBeChecked();
  await page.locator('#guestPlayBtn').click();
  expect(await page.evaluate(() => learningLevel)).toBe('csec');
  expect(await page.evaluate(() => challenge.runs.length)).toBe(1);
  expect(await page.evaluate(() => activeAdventure)).not.toBe(completedMap);
  expect(await page.evaluate(() => window.__guestTestInserts)).toEqual([]);
});

test('an explicit guest level change starts a separate challenge at the selected level', async ({ page }) => {
  await openGame(page, { sdk: false });
  await beginGuest(page, 'csec');
  await completeIsland(page);
  await page.locator('#homeFromResults').click();
  await expect(page.locator('input[name="learningLevel"][value="csec"]')).toBeChecked();
  await page.locator('input[name="learningLevel"][value="third"]').check();
  await page.locator('#guestPlayBtn').click();
  expect(await page.evaluate(() => learningLevel)).toBe('third');
  expect(await page.evaluate(() => challenge.runs)).toEqual([]);
  expect(await page.evaluate(() => window.__guestTestInserts)).toEqual([]);
  await enterExpedition(page);
  await page.locator('#homeFromGame').click();
  await page.locator('input[name="learningLevel"][value="csec"]').check();
  await page.locator('#guestPlayBtn').click();
  expect(await page.evaluate(() => challenge.runs.length)).toBe(1);
});

for (const outcome of ['success', 'error']) {
  test(`a delayed school save ${outcome} does not overwrite a subsequent guest result notice`, async ({ page }) => {
    await openGame(page, { user: schoolUser, delayInsert: true });
    await page.getByLabel('Class', { exact: true }).fill('Test Class');
    await page.getByRole('button', { name: 'Start Adventure' }).click();
    await enterExpedition(page);
    await completeIsland(page);
    await expect(page.locator('#saveStatus')).toHaveText('Saving your island result...');
    await expect.poll(() => page.evaluate(() => window.__guestTestInserts.length)).toBe(1);
    await page.locator('#homeFromResults').click();
    await beginGuest(page);
    await completeIsland(page);
    await expect(page.locator('#saveStatus')).toContainText(/guest/i);
    const guestNotice = await page.locator('#saveStatus').textContent();

    await page.evaluate(message => window.__resolveTestInsert(message), outcome === 'error' ? 'Delayed save failed' : null);
    await expect.poll(() => page.evaluate(() => savingAttemptIds.size)).toBe(0);
    await expect(page.locator('#saveStatus')).toHaveText(guestNotice);
    await expect(page.locator('#retrySaveBtn')).toBeHidden();
    const inserts = await page.evaluate(() => window.__guestTestInserts);
    expect(inserts).toHaveLength(1);
    expect(inserts[0].user_id).toBe(schoolUser.id);
    expect(await page.evaluate(() => challenge.ownerId)).toBe('guest');
  });
}
