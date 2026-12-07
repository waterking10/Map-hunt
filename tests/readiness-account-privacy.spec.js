const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');

const gameUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const schoolUser = {
  id: 'ffffffff-ffff-4fff-8fff-ffffffffffff',
  email: 'privacy.test@queenscollege.edu.bb',
  user_metadata: { full_name: 'Privacy Test Student' }
};
const setupNotice = 'School result recording needs a setup update. Your result is kept in this browser. Tell your teacher and retry later.';

async function openGame(page, { signedIn = false, errors = [], loseFirstResponse = false } = {}) {
  await page.addInitScript(({ user, insertErrors, loseResponse }) => {
    window.__privacyInsertAttempts = [];
    window.__privacySuccessfulWrites = [];
    const client = {
      auth: {
        getSession: async () => ({ data: { session: user ? { user } : null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signInWithOAuth: async () => ({ data: {}, error: null }),
        signOut: async () => ({ error: null })
      },
      from: () => ({ insert: async payload => {
        window.__privacyInsertAttempts.push(structuredClone(payload));
        if (loseResponse && window.__privacyInsertAttempts.length === 1) {
          // The database committed this attempt, but its success response never
          // reached the client. A retry must recover without making a second row.
          window.__privacySuccessfulWrites.push(structuredClone(payload));
          throw new Error('Network response lost after commit');
        }
        const error = insertErrors.shift() || null;
        if (!error) window.__privacySuccessfulWrites.push(structuredClone(payload));
        return { error };
      } })
    };
    Object.defineProperty(window, 'supabase', {
      configurable: true, get: () => ({ createClient: () => client }), set() {}
    });
  }, { user: signedIn ? schoolUser : null, insertErrors: errors, loseResponse: loseFirstResponse });
  await page.route('https://**', route => route.abort());
  await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
  if (signedIn) await expect(page.locator('#authStatus')).toContainText(schoolUser.email);
}

async function enterGame(page, { signedIn = false } = {}) {
  await page.locator('input[name="learningLevel"][value="third"]').check();
  if (signedIn) {
    await page.getByLabel('Class', { exact: true }).fill('Privacy Test Class');
    await page.locator('#startBtn').click();
  } else await page.locator('#guestPlayBtn').click();
  await page.locator('#beginBtn').click();
  await expect(page.locator('#game')).toHaveClass(/active/);
  await expect(page.locator('#skillPopup')).toBeVisible();
  while (await page.locator('#skillPopup').isVisible()) await page.locator('#nextSkillSlide').click();
}

async function finishBoundary(page) {
  // Result-boundary fixture. Full geography playthroughs verify scored answers;
  // these checks exercise privacy communication and submission error handling.
  await page.evaluate(() => {
    questions.forEach((_, i) => answeredIndices.add(i));
    correct = questions.length;
    xp = questions.length * 100;
    gold = xp;
    finish();
  });
  await expect(page.locator('#results')).toHaveClass(/active/);
}

async function checkPrivacyDisclosure(details) {
  await expect(details).toBeVisible();
  const summary = details.locator('summary');
  await summary.focus();
  await summary.press('Enter');
  await expect(details).toHaveAttribute('open');
  await expect(details).toContainText(/guest/i);
  await expect(details).toContainText(/browser/i);
  await expect(details).toContainText(/shared|same browser/i);
  await expect(details).toContainText(/account ID/i);
  await expect(details).toContainText(/email/i);
  await expect(details).toContainText(/name/i);
  await expect(details).toContainText(/class/i);
  await expect(details).toContainText(/map/i);
  await expect(details).toContainText(/level/i);
  await expect(details).toContainText(/score/i);
  await expect(details).toContainText(/XP/i);
  await expect(details).toContainText(/gold/i);
  await expect(details).toContainText(/teacher/i);
  await expect(details).toContainText(/how long/i);
  await expect(details).toContainText(/does not delete|doesn't delete/i);
  await summary.press('Space');
  await expect(details).not.toHaveAttribute('open');
}

for (const viewport of [
  { name: 'desktop', width: 1280, height: 900 },
  { name: 'phone', width: 390, height: 844 }
]) {
  test(`${viewport.name} privacy explanations are keyboard-accessible on entry and results`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await openGame(page);
    await checkPrivacyDisclosure(page.locator('#landing details.data-privacy'));
    await enterGame(page);
    await finishBoundary(page);
    await checkPrivacyDisclosure(page.locator('#results details.data-privacy'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.evaluate(() => window.__privacyInsertAttempts)).toEqual([]);
  });
}

for (const code of ['PGRST204', '42501']) {
  test(`${code} gives a clear setup notice and retries the same attempt safely`, async ({ page }) => {
    await openGame(page, {
      signedIn: true,
      errors: [{ code, message: 'Internal fixture details must not be shown to the student' }]
    });
    await enterGame(page, { signedIn: true });
    await finishBoundary(page);
    await expect(page.locator('#saveStatus')).toHaveText(setupNotice);
    await expect(page.locator('#retrySaveBtn')).toBeVisible();
    const originalRun = await page.evaluate(() => structuredClone(challenge.runs[0]));
    expect(await page.evaluate(() => window.__privacySuccessfulWrites)).toEqual([]);
    await page.locator('#retrySaveBtn').click();
    await expect(page.locator('#saveStatus')).toHaveText('Island result recorded for your signed-in account. This score is not yet verified for formal grading.');
    await expect(page.locator('#retrySaveBtn')).toBeHidden();
    const attempts = await page.evaluate(() => window.__privacyInsertAttempts);
    expect(attempts).toHaveLength(2);
    expect(attempts[0]).toEqual(attempts[1]);
    expect(attempts[1].attempt_id).toBe(originalRun.attemptId);
    expect(await page.evaluate(() => window.__privacySuccessfulWrites)).toEqual([attempts[1]]);
    expect(await page.evaluate(() => challenge.runs)).toEqual([originalRun]);
    // Reinvoking save after success must not submit the same in-memory result again.
    await page.evaluate(() => saveMapHuntSession());
    expect(await page.evaluate(() => window.__privacyInsertAttempts.length)).toBe(2);
  });
}

test('an ordinary network failure retains the existing retry notice and local result', async ({ page }) => {
  await openGame(page, { signedIn: true, errors: [{ message: 'Network request failed' }] });
  await enterGame(page, { signedIn: true });
  await finishBoundary(page);
  await expect(page.locator('#saveStatus')).toHaveText('Your result is shown, but it could not be recorded.');
  await expect(page.locator('#retrySaveBtn')).toBeVisible();
  expect(await page.evaluate(() => challenge.runs.length)).toBe(1);
  expect(await page.evaluate(() => window.__privacySuccessfulWrites)).toEqual([]);
});

test('guest results remain local even when a school account is signed in', async ({ page }) => {
  await openGame(page, { signedIn: true });
  await enterGame(page);
  await finishBoundary(page);
  await expect(page.locator('#saveStatus')).toContainText('not sent to a school account');
  expect(await page.evaluate(() => window.__privacyInsertAttempts)).toEqual([]);
  expect(await page.evaluate(() => challenge.ownerId)).toBe('guest');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('map-hunt-three-island-v3:guest:third')).runs.length)).toBe(1);
});

test('a lost success response recovers from the exact user-attempt duplicate without a second write', async ({ page }) => {
  await openGame(page, {
    signedIn: true,
    loseFirstResponse: true,
    errors: [{
      code: '23505',
      message: 'duplicate key value violates unique constraint "game_sessions_user_attempt_idx"'
    }]
  });
  await enterGame(page, { signedIn: true });
  await finishBoundary(page);
  await expect(page.locator('#saveStatus')).toHaveText('Your result is shown, but it could not be recorded.');
  await expect(page.locator('#retrySaveBtn')).toBeVisible();
  const originalRun = await page.evaluate(() => structuredClone(challenge.runs[0]));
  expect(await page.evaluate(() => window.__privacySuccessfulWrites.length)).toBe(1);
  await page.locator('#retrySaveBtn').click();
  await expect(page.locator('#saveStatus')).toHaveText('Island result recorded for your signed-in account. This score is not yet verified for formal grading.');
  await expect(page.locator('#retrySaveBtn')).toBeHidden();
  const attempts = await page.evaluate(() => window.__privacyInsertAttempts);
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
  expect(attempts[1].attempt_id).toBe(originalRun.attemptId);
  expect(await page.evaluate(() => window.__privacySuccessfulWrites)).toEqual([attempts[0]]);
  expect(await page.evaluate(() => challenge.runs)).toEqual([originalRun]);
  await page.evaluate(() => saveMapHuntSession());
  expect(await page.evaluate(() => window.__privacyInsertAttempts.length)).toBe(2);
});

test('an unrelated primary-key duplicate remains a failed save with retry available', async ({ page }) => {
  await openGame(page, {
    signedIn: true,
    errors: [{ code: '23505', message: 'duplicate key value violates unique constraint "game_sessions_pkey"' }]
  });
  await enterGame(page, { signedIn: true });
  await finishBoundary(page);
  await expect(page.locator('#saveStatus')).toHaveText('Your result is shown, but it could not be recorded.');
  await expect(page.locator('#retrySaveBtn')).toBeVisible();
  expect(await page.evaluate(() => window.__privacySuccessfulWrites)).toEqual([]);
  expect(await page.evaluate(() => savedAttemptIds.size)).toBe(0);
  expect(await page.evaluate(() => challenge.runs.length)).toBe(1);
});
