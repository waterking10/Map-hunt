const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const crypto = require('node:crypto');
const { test, expect } = require('@playwright/test');

const root = path.resolve(__dirname, '..');
// Checksums captured from the four embedded images before extraction. Changing
// delivery must not change source pixels used by the calibrated geography tools.
const maps = [
  { file: 'basseterre.png', bytes: 5900852, sha256: '04e6f784b14738d52eba8db9f67be80ee2b9b86ef9e3da830b2170c292c316b2' },
  { file: 'marigot.jpg', bytes: 3984970, sha256: '2df0609041e25f9a36c2e513672ca566b1d3dc6f61d7e789e5e42f10cd251355' },
  { file: 'savanna-la-mar.jpg', bytes: 5769124, sha256: '834245933d703f8b337974eea3511186d4019c15b969da4ca224caa013ee7546' },
  { file: 'speightstown.jpg', bytes: 3727537, sha256: 'f7f31986ee5c1487b0ab929ac64852c484935cd198f1e818a280ba907f49be01' }
];
const mimeTypes = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png',
  '.webm': 'video/webm', '.json': 'application/json', '.svg': 'image/svg+xml'
};
let server;
let origin;

test.beforeAll(async () => {
  server = http.createServer((request, response) => {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    const file = path.resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname));
    if (!file.startsWith(root + path.sep)) {
      response.writeHead(403).end();
      return;
    }
    fs.stat(file, (error, stat) => {
      if (error || !stat.isFile()) {
        response.writeHead(404).end();
        return;
      }
      response.writeHead(200, {
        'Content-Type': mimeTypes[path.extname(file)] || 'application/octet-stream',
        'Content-Length': stat.size
      });
      if (request.method === 'HEAD') response.end();
      else fs.createReadStream(file).pipe(response);
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});

test.afterAll(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
});

async function openGame(page) {
  await page.addInitScript(() => {
    const client = {
      auth: {
        getSession: async () => ({ data: { session: null }, error: null }),
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
        signInWithOAuth: async () => ({ data: {}, error: null }),
        signOut: async () => ({ error: null })
      },
      from: () => ({ insert: async () => ({ error: null }) })
    };
    Object.defineProperty(window, 'supabase', {
      configurable: true, get: () => ({ createClient: () => client }), set() {}
    });
  });
  await page.route('https://**', route => route.abort());
  const mapRequests = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.startsWith('/assets/maps/')) mapRequests.push(path.posix.basename(url.pathname));
  });
  const response = await page.goto(origin, { waitUntil: 'networkidle' });
  expect(Number(response.headers()['content-length'])).toBeLessThan(250_000);
  expect(mapRequests).toEqual([]);
  return mapRequests;
}

async function beginGuest(page, level) {
  await page.locator(`input[name="learningLevel"][value="${level}"]`).check();
  await page.locator('#guestPlayBtn').click();
  await expect(page.locator('#tutorial')).toHaveClass(/active/);
  await page.locator('#beginBtn').click();
  await expect(page.locator('#game')).toHaveClass(/active/);
  if (level !== 'real-csec') {
    await expect(page.locator('#skillPopup')).toBeVisible();
    while (await page.locator('#skillPopup').isVisible()) await page.locator('#nextSkillSlide').click();
  }
}

test('map extraction preserves every source image and keeps the initial HTML small', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  expect(Buffer.byteLength(html)).toBeLessThan(250_000);
  expect(html).not.toMatch(/data:image\/(?:png|jpeg);base64,/);
  for (const map of maps) {
    const bytes = fs.readFileSync(path.join(root, 'assets', 'maps', map.file));
    expect(bytes.length).toBe(map.bytes);
    expect(crypto.createHash('sha256').update(bytes).digest('hex')).toBe(map.sha256);
  }
});

test('landing and Level 1 gameplay never request a topographic image', async ({ page }) => {
  const requests = await openGame(page);
  await beginGuest(page, 'third');
  await page.waitForLoadState('networkidle');
  expect(requests).toEqual([]);
  await expect(page.locator('#topoImage')).not.toHaveAttribute('src');
});

for (const [surveyIndex, map] of maps.entries()) {
  test(`Level 2 loads only ${map.file}, when its topographic question opens`, async ({ page }) => {
    const requests = await openGame(page);
    await page.evaluate(selected => {
      const randomValues = [0.001, (selected + 0.01) / 4];
      Math.random = () => randomValues.shift() ?? 0.5;
    }, surveyIndex);
    await beginGuest(page, 'csec');
    await page.waitForLoadState('networkidle');
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => activeSheet)).toBe(surveyIndex);
    const topoIndex = await page.evaluate(() => questions.findIndex(question => question.topo));
    const imageResponse = page.waitForResponse(response => new URL(response.url()).pathname === `/assets/maps/${map.file}`);
    await page.locator('#questionJump button').nth(topoIndex).click();
    expect((await imageResponse).ok()).toBe(true);
    await expect(page.locator('#topoMapWrap')).toBeVisible();
    await page.locator('#topoImage').evaluate(image => image.decode());
    expect(await page.locator('#topoImage').evaluate(image => image.naturalWidth)).toBeGreaterThan(0);
    expect([...new Set(requests)]).toEqual([map.file]);
  });
}

for (const [sheetIndex, map] of maps.slice(1).entries()) {
  test(`Level 3 requests only its selected ${map.file} sheet`, async ({ page }) => {
    const requests = await openGame(page);
    await page.evaluate(selected => { Math.random = () => (selected + 0.01) / 3; }, sheetIndex);
    const imageResponse = page.waitForResponse(response => new URL(response.url()).pathname === `/assets/maps/${map.file}`);
    await beginGuest(page, 'real-csec');
    expect((await imageResponse).ok()).toBe(true);
    await expect(page.locator('#realCsecWorkspace')).toBeVisible();
    await expect(page.locator('#realCsecMap image').first()).toHaveAttribute('href', `assets/maps/${map.file}`);
    await page.waitForLoadState('networkidle');
    expect([...new Set(requests)]).toEqual([map.file]);
  });
}

test('all four external map files decode when served over HTTP', async ({ page }) => {
  await openGame(page);
  const dimensions = await page.evaluate(async files => {
    return Promise.all(files.map(async file => {
      const image = new Image();
      image.src = `/assets/maps/${file}`;
      await image.decode();
      return { file, width: image.naturalWidth, height: image.naturalHeight };
    }));
  }, maps.map(map => map.file));
  for (const image of dimensions) {
    expect(image.width).toBeGreaterThan(2000);
    expect(image.height).toBeGreaterThan(1500);
  }
});
