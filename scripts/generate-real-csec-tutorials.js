/* Record the real topographic tool module; no scored expedition is submitted. */
const fs = require('node:fs/promises');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { seekDecodedFrame } = require('./verify-tutorial-videos');
const { installTrainingExample } = require('./tutorial-training');

const root = path.join(__dirname, '..');
const outputDir = path.join(root, 'assets', 'tutorials', 'real-csec');
const captureDir = path.join(root, 'test-results', 'real-csec-recordings');
const size = { width: 1280, height: 720 };
const HOLD_MS = 6500;
const CAPTION_FONT = 64;
const lessonFiles = ['tools-key', 'grid-references', 'distance', 'bearings', 'gradient', 'interpretation'];
const wait = (page, time) => page.waitForTimeout(time);
let capture;
let scoredCatalog = [];
function selectedLessons() {
  const requested = process.env.MAP_HUNT_REAL_CSEC_TUTORIAL?.split(',');
  const selected = requested ? lessonFiles.filter(id => requested.some(fragment => id.includes(fragment))) : lessonFiles;
  if (!selected.length) throw Error('No matching Real CSEC tutorial');
  return selected;
}

async function hold(page, key, text) {
  const info = await page.evaluate(({ text, font }) => {
    const caption = document.querySelector('#realCsecRecordingCaption');
    const canvas = document.createElement('canvas'), context = canvas.getContext('2d');
    context.font = `800 ${font}px Arial`;
    const maximum = caption.clientWidth - 36;
    let formatted = text;
    if (text.split('\n').some(line => context.measureText(line).width > maximum)) {
      const words = text.replace(/\s+/g, ' ').split(' ');
      let best;
      for (let split = 1; split < words.length; split++) {
        const first = words.slice(0, split).join(' '), second = words.slice(split).join(' ');
        const firstWidth = context.measureText(first).width, secondWidth = context.measureText(second).width;
        if (Math.max(firstWidth, secondWidth) <= maximum && (!best || Math.abs(firstWidth - secondWidth) < best.balance)) best = { text: `${first}\n${second}`, balance: Math.abs(firstWidth - secondWidth) };
      }
      if (!best) throw Error('Instruction needs shorter wording: ' + text);
      formatted = best.text;
    }
    caption.textContent = formatted;
    const bounds = caption.getBoundingClientRect();
    if (caption.scrollHeight > caption.clientHeight + 1 || bounds.bottom > 720 || bounds.top < 520) throw Error('Caption does not fit its reserved band: ' + text);
    return { captionFontPx: font, captionBounds: bounds.toJSON(), view: window.trainingTools.getState().view };
  }, { text, font: CAPTION_FONT });
  capture.scenes.push({ key, text, startSeconds: (Date.now() - capture.startedAt) / 1000, holdSeconds: HOLD_MS / 1000, ...info });
  await wait(page, HOLD_MS);
}

async function slowDrag(page, from, to, duration = 2800) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  const steps = Math.ceil(duration / 45);
  for (let step = 1; step <= steps; step++) {
    const point = { x: from.x + (to.x - from.x) * step / steps, y: from.y + (to.y - from.y) * step / steps };
    await page.mouse.move(point.x, point.y);
    await wait(page, duration / steps);
  }
  await page.mouse.up();
}

async function screenPoint(page, point) {
  return page.locator('#realCsecMap').evaluate((svg, value) => {
    const result = new DOMPoint(value.x, value.y).matrixTransform(svg.getScreenCTM());
    return { x: result.x, y: result.y };
  }, point);
}

async function focusPoints(page, points, padding = 150) {
  const left = Math.min(...points.map(point => point.x)), top = Math.min(...points.map(point => point.y));
  const right = Math.max(...points.map(point => point.x)), bottom = Math.max(...points.map(point => point.y));
  await page.evaluate(bounds => trainingTools.focusRegion(bounds), { x: left - padding, y: top - padding, width: right - left + padding * 2, height: bottom - top + padding * 2 });
  await wait(page, 350);
}

async function toggle(page, tool, on) {
  const button = page.locator(`[data-tool="${tool}"]`);
  const current = await button.getAttribute('aria-pressed') === 'true';
  if (current !== on) await button.click();
  if (await button.getAttribute('aria-pressed') !== String(on)) throw Error(`The real ${tool} button did not toggle`);
  capture.actions.push({ tool, on, time: (Date.now() - capture.startedAt) / 1000 });
}

async function setupTraining(page, id) {
  const html = await fs.readFile(path.join(root, 'index.html'), 'utf8');
  const match = html.match(/name:'Dominica — Marigot',src:'([^']+)'/);
  if (!match) throw Error('The existing Marigot source image was not found');
  const [tools, content, css] = await Promise.all([
    fs.readFile(path.join(root, 'scripts', 'real-csec-tools.js'), 'utf8'),
    fs.readFile(path.join(root, 'scripts', 'real-csec-content.js'), 'utf8'),
    fs.readFile(path.join(root, 'assets', 'real-csec-tools.css'), 'utf8')
  ]);
  await page.route('https://**', route => route.abort());
  await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>${css}
    *{box-sizing:border-box}html,body{margin:0;width:1280px;height:720px;overflow:hidden;background:#082f40;color:#fff;font-family:Arial}
    #trainingHost{position:absolute;left:8px;right:8px;top:8px;height:500px;background:#fff4d6}
    #realCsecRecordingCaption{position:absolute;left:12px;right:12px;top:526px;height:182px;padding:7px 14px;display:flex;align-items:center;justify-content:center;text-align:center;background:#061f2e;color:white;border:4px solid #fff3bd;border-radius:14px;font:800 ${CAPTION_FONT}px/1.08 Arial;white-space:pre-line}
    #trainingHost button{font:700 20px Arial;min-height:44px}
    #trainingHost *{animation:none!important;transition:none!important}
  </style></head><body><main id="trainingHost"></main><div id="realCsecRecordingCaption"></div></body></html>`);
  await page.addScriptTag({ content });
  await page.addScriptTag({ content: tools });
  // The content module supplies independently checked, unscored examples.
  const bearingAngle = [157, 173, 197, 211, 253, 277, 307, ...Array.from({ length: 360 }, (_, angle) => angle)]
    .find(angle => !scoredCatalog.some(question => question.type === 'bearing' && Math.abs(((angle - Number(question.answer) + 540) % 360) - 180) <= (question.tolerance ?? 5)));
  if (bearingAngle === undefined) throw Error('No distinct training bearing remains');
  return page.evaluate(({ source, id, bearingAngle }) => {
    const metadata = RealCsecContent.sheets.find(sheet => sheet.id === 'marigot');
    if (!metadata) throw Error('No verified Marigot sheet metadata');
    const sheet = { ...metadata, source };
    const training = RealCsecContent.training;
    if (!training) throw Error('No separate topographic tutorial examples');
    const a = { ...training.a }, b = { ...training.b };
    const aw = RealCsecTools.pixelToWorld(sheet, a), radians = bearingAngle * Math.PI / 180;
    const gridB = RealCsecTools.worldToPixel(sheet, { x: aw.x + Math.sin(radians) * 160, y: aw.y - Math.cos(radians) * 160 });
    const bearingB = { ...gridB, id: 'training-bearing-b', label: 'Training B — unscored point' };
    const examples = {
      'tools-key': { points: [], description: 'Read the road/track samples in the original key; no scored answer is supplied.' },
      'grid-references': { points: [{ ...a, label: 'Training T — TR76' }], four: training.four, six: training.six },
      distance: { points: [a, b], answer: training.distance, mapCm: training.distance * 100000 / sheet.scaleDenominator },
      bearings: { points: [a, bearingB], answer: Math.round(RealCsecContent.bearing(sheet, a, bearingB)) },
      gradient: { points: [a, b], answer: training.gradient, distanceKm: training.distance, verticalMetres: training.verticalMetres, verticalFeet: Math.abs(a.elevation - b.elevation) },
      interpretation: { points: [], description: 'Observe contour spacing and watercourse direction in an unscored training area; teach evidence structure without reproducing a scored response.' }
    };
    window.trainingSheet = sheet;
    window.trainingExamples = examples;
    window.trainingTools = RealCsecTools.mount(document.querySelector('#trainingHost'), { onTutorial() {} });
    trainingTools.setSheet(sheet);
    trainingTools.setActive(true);
    const example = examples[id];
    if (!example) throw Error('Unknown real CSEC recording lesson');
    trainingTools.setQuestion({ points: example.points || [] });
    return { sheetId: sheet.id, scaleDenominator: sheet.scaleDenominator, elevationUnit: sheet.elevationUnit, example };
  }, { source: match[1], id, bearingAngle }).then(async data => {
    const imageReady = await page.evaluate(() => new Promise((resolve, reject) => {
      const image = new Image(); image.onload = () => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))); image.onerror = reject; image.src = trainingSheet.source;
    }));
    if (!imageReady) throw Error('Training map did not decode');
    assertSeparateExample(id, data.example);
    return data;
  });
}

function assertSeparateExample(id, example) {
  const circular = (a, b) => Math.abs(((Number(a) - Number(b) + 540) % 360) - 180);
  const sixClose = (a, b) => String(a).length === 6 && String(b).length === 6 && Math.abs(Number(String(a).slice(0, 3)) - Number(String(b).slice(0, 3))) <= 1 && Math.abs(Number(String(a).slice(3)) - Number(String(b).slice(3))) <= 1;
  const collision = scoredCatalog.find(question => {
    const answers = [question.answer, ...(question.answers || [])];
    if (id === 'grid-references') return answers.some(answer => (['number', 'topo-grid'].includes(question.type) && String(answer) === example.four) || (question.type === 'six' && sixClose(answer, example.six)));
    if (id === 'distance' && question.type === 'distance') return Math.abs(example.answer - Number(question.answer)) <= (question.tolerance ?? 0.1) + 1e-8;
    if (id === 'bearings' && question.type === 'bearing') return circular(example.answer, question.answer) <= (question.tolerance ?? 5);
    if (id === 'gradient' && question.type === 'gradient') return Math.abs(example.answer - Number(question.answer)) <= (question.tolerance ?? 100 / question.verticalInterval) + 1e-8;
    return false;
  });
  if (collision) throw Error(`${id}: tutorial answer overlaps a scored question: ${collision.q || collision.prompt}`);
  const scoredPoints = scoredCatalog.flatMap(question => question.points || (question.target ? [question.target] : []));
  if (example.points.some(point => scoredPoints.some(scored => Math.hypot(point.x - scored.x, point.y - scored.y) < 0.01))) throw Error(`${id}: training point duplicates a scored point`);
}

async function loadScoredCatalog(browser) {
  const page = await browser.newPage();
  await page.route('https://**', route => route.abort());
  await page.goto(pathToFileURL(path.join(root, 'index.html')).href, { waitUntil: 'domcontentloaded' });
  const legacy = await page.evaluate(installTrainingExample, 'number');
  const current = await page.evaluate(() => RealCsecContent.allQuestions().map(question => ({ type: question.type, answer: question.answer, q: question.q, tolerance: question.tolerance, points: question.points, target: question.target })));
  scoredCatalog = [...legacy.scoredCatalog, ...current];
  await page.close();
  if (scoredCatalog.length < 170) throw Error('Incomplete scored-question catalogue for tutorial separation');
}

async function verify() {
  const plans = JSON.parse(await fs.readFile(path.join(outputDir, 'recording-plan.json'), 'utf8'));
  const browser = await chromium.launch({ headless: true });
  const results = [];
  let previous = [];
  try { previous = JSON.parse(await fs.readFile(path.join(outputDir, 'manifest.json'), 'utf8')); } catch (_) {}
  try {
    await loadScoredCatalog(browser);
    for (const id of selectedLessons()) {
      const plan = plans.find(item => item.id === id);
      if (!plan || plan.scenes.length < 5 || plan.scenes.some(scene => scene.holdSeconds < 6.5 || scene.captionFontPx < 64)) throw Error(`${id}: missing readable scene plan`);
      assertSeparateExample(id, plan.example);
      if (plan.example.scoredCatalogCount !== scoredCatalog.length || plan.example.collisions.length) throw Error(`${id}: incomplete example separation proof`);
      const required = { 'tools-key': ['ruler', 'protractor', 'grid', 'legend'], 'grid-references': ['grid'], distance: ['ruler'], bearings: ['protractor'], gradient: ['ruler'], interpretation: ['legend'] }[id];
      if (required.some(tool => ![true, false].every(on => plan.actions.some(action => action.tool === tool && action.on === on)))) throw Error(`${id}: missing actual tool on/off actions`);
      const file = `${id}.webm`, media = await fs.readFile(path.join(outputDir, file));
      const page = await browser.newPage({ viewport: size });
      await page.route('http://real-csec-media.local/**', route => {
        if (new URL(route.request().url()).pathname === '/player') return route.fulfill({ contentType: 'text/html', body: '<style>html,body{margin:0;background:#082f40}video{display:block;width:1280px;height:720px;object-fit:contain}</style><video preload="auto" muted></video>' });
        const range = /^bytes=(\d+)-(\d*)$/.exec(route.request().headers().range || '');
        if (range) {
          const start = Number(range[1]), end = Math.min(range[2] ? Number(range[2]) : media.length - 1, media.length - 1);
          if (start > end) return route.fulfill({ status: 416, headers: { 'Content-Range': `bytes */${media.length}` } });
          return route.fulfill({ status: 206, contentType: 'video/webm', body: media.subarray(start, end + 1), headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${media.length}`, 'Content-Length': String(end - start + 1) } });
        }
        return route.fulfill({ contentType: 'video/webm', body: media, headers: { 'Accept-Ranges': 'bytes', 'Content-Length': String(media.length) } });
      });
      await page.goto('http://real-csec-media.local/player');
      const video = page.locator('video');
      await video.evaluate((element, name) => { element.src = '/' + name; element.load(); }, file);
      await video.evaluate(element => new Promise((resolve, reject) => {
        if (element.readyState >= 1) return resolve();
        element.addEventListener('loadedmetadata', resolve, { once: true });
        element.addEventListener('error', () => reject(Error('Video did not decode')), { once: true });
        setTimeout(() => reject(Error('Timed out loading media')), 15000);
      }));
      const metadata = await video.evaluate(element => ({ duration: element.duration, width: element.videoWidth, height: element.videoHeight }));
      if (!Number.isFinite(metadata.duration) || metadata.duration < 32 || metadata.duration > 150 || metadata.width !== 1280 || metadata.height !== 720) throw Error(`${file}: invalid decoded media dimensions/duration`);
      const scene = plan.scenes[Math.floor(plan.scenes.length / 2)], midpoint = scene.startSeconds + scene.holdSeconds / 2;
      await seekDecodedFrame(video, midpoint - 0.75);
      const pixels = async () => video.evaluate(element => {
        const canvas = document.createElement('canvas'); canvas.width = 128; canvas.height = 72;
        const context = canvas.getContext('2d', { willReadFrequently: true }); context.drawImage(element, 0, 0, 128, 72);
        return Array.from(context.getImageData(0, 0, 128, 72).data);
      });
      const first = await pixels();
      await page.screenshot({ path: path.join(outputDir, `${id}.png`) });
      await seekDecodedFrame(video, midpoint + 0.75);
      const second = await pixels();
      let difference = 0;
      for (let index = 0; index < first.length; index += 4) for (let channel = 0; channel < 3; channel++) difference += Math.abs(first[index + channel] - second[index + channel]);
      const meanPixelDifference = difference / (128 * 72 * 3);
      if (meanPixelDifference > 3) throw Error(`${id}: key instruction is not still`);
      const last = plan.scenes.at(-1);
      if (last.startSeconds + last.holdSeconds > metadata.duration + 2) throw Error(`${id}: final reading hold is cut short`);
      if (id === 'gradient') {
        for (const key of ['height-a', 'height-b']) {
          const heightScene = plan.scenes.find(item => item.key === key);
          if (!heightScene) throw Error('Gradient tutorial needs separate original station-height close-ups');
          await seekDecodedFrame(video, heightScene.startSeconds + heightScene.holdSeconds / 2);
          await page.screenshot({ path: path.join(outputDir, `gradient-${key}.png`) });
        }
      }
      results.push({ id, file, ...metadata, instructionCount: plan.scenes.length, captionFontPx: 64, minimumHoldSeconds: 6.5, meanPixelDifference, actions: plan.actions, example: plan.example });
      await page.close();
    }
  } finally { await browser.close(); }
  await fs.writeFile(path.join(outputDir, 'manifest.json'), JSON.stringify(lessonFiles.map(id => results.find(item => item.id === id) || previous.find(item => item.id === id)).filter(Boolean), null, 2) + '\n');
  console.log(JSON.stringify(results.map(({ id, duration, instructionCount }) => ({ id, duration, instructionCount }))));
}

async function worldPoint(page, point) {
  return page.evaluate(value => RealCsecTools.pixelToWorld(trainingSheet, value), point);
}

async function setQuestionPoints(page, points) {
  await page.evaluate(value => trainingTools.setQuestion({ points: value }), points);
}

async function positionRuler(page, points) {
  const a = await worldPoint(page, points[0]), b = await worldPoint(page, points[1]);
  await page.evaluate(bounds => trainingTools.focusRegion(bounds), { x: a.x - 1000, y: Math.min(a.y, b.y) - 240, width: 2000, height: Math.abs(b.y - a.y) + 480, world: true });
  await toggle(page, 'ruler', true);
  const bodyPoint = await page.locator('#realCsecRuler').evaluate(group => {
    const p = new DOMPoint(12, 12).matrixTransform(group.getScreenCTM()); return { x: p.x, y: p.y };
  });
  const destination = await screenPoint(page, { x: a.x + 12, y: a.y + 12 });
  await slowDrag(page, bodyPoint, destination);
  const atZero = await page.evaluate(() => trainingTools.getState().ruler);
  if (Math.hypot(atZero.x - a.x, atZero.y - a.y) > 0.6) throw Error('The real ruler zero did not reach training A');
  const handle = await page.locator('#realCsecRulerRotate circle').first().evaluate(node => {
    const local = { x: Number(node.getAttribute('cx')), y: Number(node.getAttribute('cy')) };
    const p = new DOMPoint(local.x, local.y).matrixTransform(node.getScreenCTM()); return { ...local, screen: { x: p.x, y: p.y } };
  });
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const target = await screenPoint(page, { x: a.x + handle.x * Math.cos(angle) - handle.y * Math.sin(angle), y: a.y + handle.x * Math.sin(angle) + handle.y * Math.cos(angle) });
  await slowDrag(page, handle.screen, target, 3200);
  const endAngle = await page.evaluate(() => trainingTools.getState().ruler.angle);
  const expectedAngle = ((Math.round(angle * 180 / Math.PI) % 360) + 360) % 360;
  if (Math.abs(endAngle - expectedAngle) > 1) throw Error(`The real ruler rotation failed: ${endAngle}, expected ${expectedAngle}`);
  const ruler = await page.evaluate(() => trainingTools.getState().ruler), radians = ruler.angle * Math.PI / 180;
  const projectedWorld = (b.x - a.x) * Math.cos(radians) + (b.y - a.y) * Math.sin(radians);
  const expectedCm = Math.hypot(b.x - a.x, b.y - a.y) / ruler.cmWorld;
  const actualCm = projectedWorld / ruler.cmWorld;
  if (projectedWorld > ruler.length || Math.abs(actualCm - expectedCm) > 0.01) throw Error('The calibrated ruler cannot measure the full training pair accurately');
  return { zeroErrorWorld: Math.hypot(ruler.x - a.x, ruler.y - a.y), actualAngle: ruler.angle, expectedAngle, calibratedCmWorld: ruler.cmWorld, availableLengthWorld: ruler.length, expectedMapCm: expectedCm, projectedMapCm: actualCm };
}

async function recordToolsKey(page) {
  await hold(page, 'intro', 'Choose your tools.\nThey start switched off.');
  for (const [tool, name] of [['ruler', 'Ruler'], ['protractor', 'Protractor'], ['grid', 'Six-figure grid']]) {
    await toggle(page, tool, true);
    await hold(page, `${tool}-on`, `Select ${name} to turn it on.`);
    await toggle(page, tool, false);
  }
  await hold(page, 'off', 'Select the same button again\nto turn a tool off.');
  await toggle(page, 'legend', true);
  await page.evaluate(() => trainingTools.focusRegion({ x: 3540, y: 285, width: 660, height: 330 }));
  await hold(page, 'key', 'Use this sheet’s own key.\nMatch shape, colour and line style.');
  await hold(page, 'road-key', 'Compare road and track lines.\nRead each label in the key.');
  await toggle(page, 'legend', false);
  await hold(page, 'finish', 'Turn Key / legend off\nto return to your map view.');
}

async function recordGrid(page, data) {
  const point = data.example.points[0];
  await focusPoints(page, [point], 220);
  await hold(page, 'intro', 'Grid references\nUnscored training point T');
  await hold(page, 'four', `Read left, then bottom:\n${data.example.four.slice(0, 2)} then ${data.example.four.slice(2)} → ${data.example.four}.`);
  await toggle(page, 'grid', true);
  await hold(page, 'toggle', 'Turn Six-figure grid on.\nSelect the square yourself.');
  await page.locator(`[data-square="${data.example.four.slice(0, 2)} ${data.example.four.slice(2)}"]`).click();
  await page.locator('#realCsecGridPanel').waitFor({ state: 'visible' });
  await hold(page, 'tenths', 'Zoom shows the real map square.\nEach division is one tenth.');
  await hold(page, 'easting', `Read across first: about ${data.example.six[2]} tenths.\nEasting: ${data.example.six.slice(0, 3)}.`);
  await hold(page, 'northing', `Read up next: about ${data.example.six[5]} tenths.\nNorthing: ${data.example.six.slice(3)}.`);
  await page.locator('[aria-label="Close magnified grid square"]').click();
  await toggle(page, 'grid', false);
  await hold(page, 'combine', `${data.example.six.slice(0, 3)} then ${data.example.six.slice(3)} gives ${data.example.six}.\nSwitch the grid tool off.`);
}

async function recordDistance(page, data) {
  await focusPoints(page, data.example.points, 330);
  await hold(page, 'intro', 'Distance and map scale\nUnscored training A to B');
  await hold(page, 'toggle', 'Select Ruler to turn it on.');
  await positionRuler(page, data.example.points);
  await focusPoints(page, [data.example.points[0]], 240);
  await hold(page, 'zero', 'Place zero on the centre of A.\nRotate the edge towards B.');
  await focusPoints(page, [data.example.points[1]], 240);
  await hold(page, 'measurement', `At B, read about ${data.example.mapCm.toFixed(1)} map cm.`);
  await hold(page, 'scale', 'On this 1:25,000 sheet,\n1 map cm represents 0.25 km.');
  await hold(page, 'calculation', `${data.example.mapCm.toFixed(1)} × 0.25 ≈ ${data.example.answer.toFixed(2)} km.`);
  await toggle(page, 'ruler', false);
  await hold(page, 'off', 'Select Ruler again to turn it off.');
}

async function recordBearing(page, data) {
  const [a, b] = data.example.points;
  await focusPoints(page, [a, b], 320);
  await hold(page, 'intro', 'Grid bearings\nUnscored training A to B');
  await toggle(page, 'protractor', true);
  await hold(page, 'toggle', 'Select Protractor to turn it on.');
  const aw = await worldPoint(page, a), state = await page.evaluate(() => trainingTools.getState());
  const from = await screenPoint(page, { x: state.protractor.x, y: state.protractor.y });
  const to = await screenPoint(page, aw);
  await slowDrag(page, from, to);
  const centred = await page.evaluate(() => trainingTools.getState().protractor);
  if (Math.hypot(centred.x - aw.x, centred.y - aw.y) > 0.6) throw Error('Protractor was not centred on training A');
  await hold(page, 'centre', 'Centre it on A.\nKeep 000° along grid north.');
  const radius = centred.radius * 0.91;
  const arc = [];
  for (let index = 0; index <= 70; index++) {
    const radians = (data.example.answer * index / 70 - 90) * Math.PI / 180;
    arc.push(await screenPoint(page, { x: aw.x + Math.cos(radians) * radius, y: aw.y + Math.sin(radians) * radius }));
  }
  await page.mouse.move(arc[0].x, arc[0].y); await page.mouse.down();
  for (const point of arc.slice(1)) { await page.mouse.move(point.x, point.y); await wait(page, 45); }
  await page.mouse.up();
  const actual = await page.evaluate(() => trainingTools.getState().protractor.angle);
  if (actual !== data.example.answer) throw Error(`Real bearing drag reached ${actual}, expected ${data.example.answer}`);
  await hold(page, 'ray', 'Drag the red line clockwise\nuntil it aims at B.');
  await hold(page, 'reading', `Read a three-digit grid bearing:\n${String(actual).padStart(3, '0')}°.`);
  await toggle(page, 'protractor', false);
  await hold(page, 'off', 'Select Protractor again\nto turn it off.');
}

async function recordGradient(page, data) {
  await focusPoints(page, data.example.points, 330);
  await hold(page, 'intro', 'Gradient\nUse the same units throughout.');
  // Read the original station labels, rather than relying on supplied overlays.
  await setQuestionPoints(page, []);
  const [a, b] = data.example.points;
  await page.evaluate(point => trainingTools.focusRegion({ x: point.x - 120, y: point.y - 70, width: 300, height: 170 }), a);
  await hold(page, 'height-a', 'At TR76, read 182 feet.\nUse the printed station height.');
  await page.evaluate(point => trainingTools.focusRegion({ x: point.x - 120, y: point.y - 70, width: 300, height: 170 }), b);
  await hold(page, 'height-b', 'At TR127, read 951 feet.\nThis sheet uses feet.');
  await hold(page, 'vertical-feet', `${data.example.verticalFeet} ft is the vertical interval:\n951 − 182 = ${data.example.verticalFeet} ft.`);
  await hold(page, 'vertical-metres', `${data.example.verticalFeet} × 0.3048 ≈\n${data.example.verticalMetres.toFixed(1)} metres.`);
  await setQuestionPoints(page, data.example.points);
  await positionRuler(page, data.example.points);
  await hold(page, 'horizontal', `Use Ruler for horizontal distance:\n${data.example.distanceKm.toFixed(2)} km ≈ ${Math.round(data.example.distanceKm * 1000)} m.`);
  await hold(page, 'calculation', `Horizontal ÷ vertical:\n${Math.round(data.example.distanceKm * 1000)} ÷ ${data.example.verticalMetres.toFixed(1)} ≈ ${data.example.answer.toFixed(1)}.`);
  await toggle(page, 'ruler', false);
  await hold(page, 'ratio', `Write approximately 1:${data.example.answer.toFixed(1)}.\nTurn Ruler off when finished.`);
}

async function recordInterpretation(page) {
  await page.evaluate(() => trainingTools.focusRegion({ x: 600, y: 1250, width: 700, height: 520 }));
  await hold(page, 'intro', 'Map interpretation\nBuild an explanation from evidence.');
  await hold(page, 'relief', 'Inspect contour spacing\nand the shape of valleys.');
  await hold(page, 'drainage', 'Trace a watercourse.\nCompare its route with contours.');
  await hold(page, 'land-use', 'Check unfamiliar symbols\nin this sheet’s original key.');
  await toggle(page, 'legend', true);
  await page.evaluate(() => trainingTools.focusRegion({ x: 3540, y: 900, width: 660, height: 330 }));
  await hold(page, 'key', 'Match the map symbol to the key\nbefore describing land use.');
  await toggle(page, 'legend', false);
  await hold(page, 'evidence', 'State a point, locate its evidence,\nthen explain the connection.');
}

const recorders = { 'tools-key': recordToolsKey, 'grid-references': recordGrid, distance: recordDistance, bearings: recordBearing, gradient: recordGradient, interpretation: recordInterpretation };

async function generate() {
  await fs.mkdir(outputDir, { recursive: true }); await fs.mkdir(captureDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  let plans = [];
  try { plans = JSON.parse(await fs.readFile(path.join(outputDir, 'recording-plan.json'), 'utf8')); } catch (_) {}
  try {
    await loadScoredCatalog(browser);
    const selected = selectedLessons();
    for (const id of selected) {
      const context = await browser.newContext({ viewport: size, recordVideo: { dir: captureDir, size } });
      capture = { id, file: `${id}.webm`, startedAt: Date.now(), scenes: [], actions: [] };
      const page = await context.newPage(), video = page.video();
      const data = await setupTraining(page, id);
      capture.example = { ...data.example, sheetId: data.sheetId, scoredCatalogCount: scoredCatalog.length, collisions: [] };
      await recorders[id](page, data);
      await context.close();
      await fs.copyFile(await video.path(), path.join(outputDir, `${id}.webm`));
      await video.delete();
      const plan = { ...capture }; delete plan.startedAt;
      plans = [...plans.filter(item => item.id !== id), plan];
      await fs.writeFile(path.join(outputDir, 'recording-plan.json'), JSON.stringify(lessonFiles.map(key => plans.find(item => item.id === key)).filter(Boolean), null, 2) + '\n');
      console.log(`Generated ${id}: ${plan.scenes.length} readable holds; ${scoredCatalog.length} scored questions checked.`);
    }
  } finally { await browser.close(); capture = null; }
}

async function checkGeometry() {
  const browser = await chromium.launch({ headless: true });
  try {
    await loadScoredCatalog(browser);
    const page = await browser.newPage({ viewport: size });
    capture = { startedAt: Date.now(), actions: [] };
    const data = await setupTraining(page, 'distance');
    const ruler = await positionRuler(page, data.example.points);
    const result = { sheetId: data.sheetId, ruler, catalogueChecked: scoredCatalog.length, toolActions: capture.actions };
    await fs.writeFile(path.join(root, 'test-results', 'real-csec-tutorial-geometry.json'), JSON.stringify(result, null, 2) + '\n');
    console.log(JSON.stringify(result));
  } finally { await browser.close(); capture = null; }
}

if (require.main === module) (process.argv.includes('--verify') ? verify() : process.argv.includes('--check-geometry') ? checkGeometry() : generate()).catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { setupTraining, hold, slowDrag, screenPoint, focusPoints, toggle, verify, generate, checkGeometry, loadScoredCatalog, assertSeparateExample, HOLD_MS, CAPTION_FONT };
