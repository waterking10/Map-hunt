const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { test, expect } = require('@playwright/test');

const gameUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
const lessons = ['tools-key', 'grid-references', 'distance', 'bearings', 'gradient', 'interpretation'];

async function openTutorials(page) {
  await page.goto(gameUrl, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#realCsecTutorialDialog')).toHaveCount(0);
  await page.evaluate(() => RealCsecTutorials.open({}));
  await expect(page.locator('#realCsecTutorialDialog')).toBeVisible();
}

async function expectPlaying(video) {
  await expect.poll(() => video.evaluate(element => !element.paused && element.currentTime > 0.05)).toBe(true);
}

for (const viewport of [
  { name: 'phone', width: 390, height: 844, isMobile: true, hasTouch: true },
  { name: 'desktop', width: 1280, height: 900, isMobile: false, hasTouch: false }
]) {
  test.describe(`Real CSEC tutorials at ${viewport.name} width`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height }, isMobile: viewport.isMobile, hasTouch: viewport.hasTouch });
    test.beforeEach(async ({ page }) => { await page.route('https://**', route => route.abort()); });

    test('only opens on request and all six lessons autoplay with readable text alternatives', async ({ page }) => {
      test.setTimeout(60000);
      await openTutorials(page);
      const video = page.locator('#realCsecTutorialVideo');
      for (const lesson of lessons) {
        await page.locator(`[data-lesson="${lesson}"]`).click();
        await expect(video).toHaveAttribute('src', new RegExp(`${lesson}\\.webm(?:\\?.*)?$`));
        await expect(video).toHaveAttribute('autoplay', '');
        await expect(video).toHaveAttribute('muted', '');
        await expect(video).toHaveAttribute('playsinline', '');
        await expect(video).toHaveAttribute('controls', '');
        await expect(video).toHaveCSS('aspect-ratio', '4 / 3');
        await expectPlaying(video);
        await expect(page.locator('#realCsecTutorialPlay')).toBeHidden();
        await expect(page.locator('.real-csec-tutorial-transcript')).toContainText('Text alternative:');
        const bounds = await video.boundingBox();
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
    });

    test('replay restarts the video and closing unloads it', async ({ page }) => {
      await openTutorials(page);
      const video = page.locator('#realCsecTutorialVideo');
      await expectPlaying(video);
      await video.evaluate(element => { element.pause(); element.currentTime = 9; });
      await expect.poll(() => video.evaluate(element => element.currentTime)).toBeGreaterThan(8);
      await page.locator('#realCsecTutorialReplay').click();
      await expectPlaying(video);
      expect(await video.evaluate(element => element.currentTime)).toBeLessThan(4);
      await page.getByRole('button', { name: 'Close tutorials' }).click();
      await expect(page.locator('#realCsecTutorialDialog')).not.toBeVisible();
      await expect(video).not.toHaveAttribute('src', /./);
      await expect(video).toHaveJSProperty('paused', true);
    });

    test('an autoplay rejection exposes a working manual Play fallback', async ({ page }) => {
      await page.addInitScript(() => {
        const play = HTMLMediaElement.prototype.play;
        const autoplay = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'autoplay');
        let blocked = true;
        // A real autoplay policy blocks the attribute as well as play(). Keep
        // native autoplay from racing the synthetic manual-fallback click.
        Object.defineProperty(HTMLMediaElement.prototype, 'autoplay', {
          configurable: true, get: autoplay.get,
          set(value) { autoplay.set.call(this, blocked ? false : value); }
        });
        HTMLMediaElement.prototype.play = function () { return blocked ? Promise.reject(new DOMException('Test autoplay policy', 'NotAllowedError')) : play.call(this); };
        window.__allowRealCsecMedia = () => { blocked = false; };
      });
      await openTutorials(page);
      await expect(page.locator('#realCsecTutorialPlay')).toBeVisible();
      await page.evaluate(() => window.__allowRealCsecMedia());
      await page.locator('#realCsecTutorialPlay').click();
      await expectPlaying(page.locator('#realCsecTutorialVideo'));
      await expect(page.locator('#realCsecTutorialPlay')).toBeHidden();
      await page.keyboard.press('Escape');
      await expect(page.locator('#realCsecTutorialDialog')).not.toBeVisible();
      await expect(page.locator('#realCsecTutorialVideo')).toHaveJSProperty('paused', true);
    });
  });
}
