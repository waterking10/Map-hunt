(function (global) {
  'use strict';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const WORLD_UNITS_PER_KM = 100;
  const finite = value => typeof value === 'number' && Number.isFinite(value);
  const bearing = angle => ((Math.round(angle) % 360) + 360) % 360;
  const gridLabel = value => String(((Math.floor(value) % 100) + 100) % 100).padStart(2, '0');

  function calibrationMatrix(sheet) {
    const { origin, east, north } = sheet.calibration;
    const ex = east.x - origin.x, ey = east.y - origin.y;
    const nx = north.x - origin.x, ny = north.y - origin.y;
    const determinant = ex * ny - ey * nx;
    if (![origin.x, origin.y, origin.e, origin.n, ex, ey, nx, ny, determinant].every(finite) || Math.abs(determinant) < 1e-8) {
      throw new Error('The topographic sheet needs a valid one-kilometre grid calibration.');
    }
    const a = WORLD_UNITS_PER_KM * ny / determinant;
    const b = WORLD_UNITS_PER_KM * ey / determinant;
    const c = -WORLD_UNITS_PER_KM * nx / determinant;
    const d = -WORLD_UNITS_PER_KM * ex / determinant;
    return { a, b, c, d, e: origin.e * 100 - a * origin.x - c * origin.y, f: -origin.n * 100 - b * origin.x - d * origin.y };
  }

  function pixelToWorld(sheet, point) {
    const m = calibrationMatrix(sheet);
    const x = m.a * point.x + m.c * point.y + m.e;
    const y = m.b * point.x + m.d * point.y + m.f;
    return { x, y, e: x / 100, n: -y / 100 };
  }

  function worldToPixel(sheet, point) {
    const m = calibrationMatrix(sheet), determinant = m.a * m.d - m.b * m.c;
    const x = point.x - m.e, y = point.y - m.f;
    return { x: (m.d * x - m.c * y) / determinant, y: (-m.b * x + m.a * y) / determinant };
  }

  function mount(container, options = {}) {
    if (!container || !container.ownerDocument) throw new Error('A map container is required.');
    const doc = container.ownerDocument;
    const html = (tag, attributes = {}, text) => {
      const element = doc.createElement(tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
      if (text !== undefined) element.textContent = text;
      return element;
    };
    const svg = (tag, attributes = {}, text) => {
      const element = doc.createElementNS(SVG_NS, tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
      if (text !== undefined) element.textContent = text;
      return element;
    };
    const state = {
      active: false, sheet: null, question: null, matrix: null,
      tools: { ruler: false, protractor: false, grid: false, legend: false },
      view: { x: 0, y: 0, width: 1000, height: 700 }, fullView: null,
      ruler: { x: 0, y: 0, angle: 0 }, protractor: { x: 0, y: 0, angle: 0 },
      selectedSquare: null, drag: null, legendPreviousView: null, needsFit: false
    };
    container.replaceChildren();
    container.classList.add('real-csec-tools');
    const toolbar = html('div', { class: 'real-csec-toolbar', role: 'toolbar', 'aria-label': 'Topographic map tools' });
    const buttons = {};
    for (const [name, text] of [['ruler', 'Ruler'], ['protractor', 'Protractor'], ['grid', 'Six-figure grid'], ['legend', 'Key / legend']]) {
      const button = html('button', { type: 'button', 'data-tool': name, 'aria-pressed': 'false', id: `realCsec${name[0].toUpperCase() + name.slice(1)}Toggle` }, text);
      button.addEventListener('click', () => setTool(name, !state.tools[name]));
      buttons[name] = button;
      toolbar.append(button);
    }
    for (const [action, text, label] of [['zoom-out', '−', 'Zoom map out'], ['zoom-in', '+', 'Zoom map in'], ['reset', 'Reset view', 'Reset map view'], ['tutorials', 'Tutorials', 'Open tool tutorials']]) {
      const button = html('button', { type: 'button', 'data-action': action, 'aria-label': label }, text);
      button.addEventListener('click', () => {
        if (action === 'zoom-in') zoom(1.25);
        if (action === 'zoom-out') zoom(0.8);
        if (action === 'reset') resetView();
        if (action === 'tutorials') {
          if (typeof options.onTutorial === 'function') options.onTutorial();
          else {
            instructions.hidden = !instructions.hidden;
            if (!instructions.hidden) instructions.focus();
          }
        }
      });
      toolbar.append(button);
    }
    const viewport = html('div', { class: 'real-csec-viewport', id: 'realCsecViewport' });
    const map = svg('svg', { id: 'realCsecMap', class: 'real-csec-map', role: 'group', 'aria-label': 'Topographic map with optional geography tools', tabindex: '0', preserveAspectRatio: 'xMidYMid meet' });
    const imageLayer = svg('g', { 'pointer-events': 'none' });
    const gridLayer = svg('g', { id: 'realCsecGridCells' });
    const pointsLayer = svg('g', { id: 'realCsecQuestionPoints', 'pointer-events': 'none' });
    const rulerLayer = svg('g', { id: 'realCsecRuler' });
    const protractorLayer = svg('g', { id: 'realCsecProtractor' });
    map.append(imageLayer, gridLayer, pointsLayer, rulerLayer, protractorLayer);
    viewport.append(map);
    const gridPanel = html('section', { id: 'realCsecGridPanel', class: 'real-csec-grid-panel', 'aria-label': 'Magnified grid square', hidden: '' });
    const gridHeading = html('h3', { id: 'realCsecGridTitle' });
    const gridClose = html('button', { type: 'button', class: 'real-csec-grid-close', 'aria-label': 'Close magnified grid square' }, 'Close');
    gridClose.addEventListener('click', () => closeGrid());
    const gridSvg = svg('svg', { id: 'realCsecGridSvg', role: 'img', 'aria-labelledby': 'realCsecGridTitle', viewBox: '0 0 140 150' });
    gridPanel.append(gridHeading, gridClose, gridSvg);
    viewport.append(gridPanel);
    const instructions = html('section', { id: 'realCsecInstructions', class: 'real-csec-instructions', tabindex: '-1', hidden: '', 'aria-label': 'Using the topographic tools' });
    instructions.append(html('h3', {}, 'Using the map tools'));
    instructions.append(html('p', {}, 'Select a tool button to turn it on; select it again to turn it off. Drag the map to pan and use + or − to zoom. The ruler scale stays matched to the map.'));
    instructions.append(html('p', {}, 'Drag the ruler body to move it and its round handle to rotate it. Centre the protractor on the starting feature, then drag the red line clockwise from grid north. With Six-figure grid on, select any grid square to examine its tenths.'));
    instructions.append(html('p', {}, 'Keyboard: focus a tool body and use the arrow keys to move it. Focus a rotation handle and use arrows for one-degree changes. On the map, arrows pan, + and − zoom, and 0 resets the view.'));
    const instructionsClose = html('button', { type: 'button' }, 'Close instructions');
    instructionsClose.addEventListener('click', () => { instructions.hidden = true; toolbar.querySelector('[data-action="tutorials"]').focus(); });
    instructions.append(instructionsClose);
    container.append(toolbar, viewport, instructions);

    function viewportSize() {
      return { width: Math.max(1, viewport.clientWidth || 640), height: Math.max(1, viewport.clientHeight || 420) };
    }
    function screenUnit() {
      const size = viewportSize();
      return Math.max(state.view.width / size.width, state.view.height / size.height);
    }
    function fitBounds(bounds, padding = 0.06) {
      const size = viewportSize(), aspect = size.width / size.height;
      let width = Math.max(1, bounds.width) * (1 + padding * 2), height = Math.max(1, bounds.height) * (1 + padding * 2);
      if (width / height < aspect) width = height * aspect;
      else height = width / aspect;
      return { x: bounds.x + bounds.width / 2 - width / 2, y: bounds.y + bounds.height / 2 - height / 2, width, height };
    }
    function boundsOf(points) {
      const xs = points.map(point => point.x), ys = points.map(point => point.y);
      return { x: Math.min(...xs), y: Math.min(...ys), width: Math.max(...xs) - Math.min(...xs), height: Math.max(...ys) - Math.min(...ys) };
    }
    function pixelBounds(bounds) {
      return boundsOf([
        { x: bounds.x, y: bounds.y }, { x: bounds.x + bounds.width, y: bounds.y },
        { x: bounds.x, y: bounds.y + bounds.height }, { x: bounds.x + bounds.width, y: bounds.y + bounds.height }
      ].map(point => pixelToWorld(state.sheet, point)));
    }
    function imageElement() {
      const m = state.matrix;
      return svg('image', { href: state.sheet.source, x: 0, y: 0, width: state.sheet.width, height: state.sheet.height, transform: `matrix(${m.a} ${m.b} ${m.c} ${m.d} ${m.e} ${m.f})`, preserveAspectRatio: 'none' });
    }
    function screenToWorld(event) {
      const matrix = map.getScreenCTM();
      if (!matrix) return null;
      return new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    }
    function render() {
      map.setAttribute('viewBox', `${state.view.x} ${state.view.y} ${state.view.width} ${state.view.height}`);
      for (const [tool, button] of Object.entries(buttons)) button.setAttribute('aria-pressed', String(state.tools[tool]));
      renderPoints();
      renderRuler();
      renderProtractor();
    }
    function renderPoints() {
      pointsLayer.replaceChildren();
      if (!state.sheet) return;
      const unit = screenUnit();
      for (const point of state.question?.points || []) {
        if (!finite(point.x) || !finite(point.y)) continue;
        const p = pixelToWorld(state.sheet, point);
        pointsLayer.append(svg('circle', { cx: p.x, cy: p.y, r: 4 * unit, fill: '#164d89', stroke: '#fff', 'stroke-width': 2 * unit }));
        const label = point.shortLabel ?? (/^[A-Z]$/.test(point.id || '') ? point.id : point.label ?? point.id ?? '');
        const text = svg('text', { x: p.x + 8 * unit, y: p.y - 9 * unit, 'font-family': 'Arial, sans-serif', 'font-size': 13 * unit, 'font-weight': 'bold', fill: '#143a60', stroke: '#fff', 'stroke-width': 3 * unit, 'paint-order': 'stroke' }, label);
        text.setAttribute('aria-label', point.label ?? label);
        pointsLayer.append(text);
      }
    }
    function restoreFocus(id) {
      if (id) doc.getElementById(id)?.focus({ preventScroll: true });
    }
    function rulerSpec() {
      const printedScale = state.sheet?.scaleDenominator;
      const hasPrintedScale = finite(printedScale) && printedScale > 0;
      if (!hasPrintedScale) return { unit: 'km', unitWorld: 100, count: 10, cmWorld: null };
      const cmWorld = printedScale / 1000, points = state.sheet.features;
      let count = 30;
      if ([points?.a?.x, points?.a?.y, points?.b?.x, points?.b?.y].every(finite)) {
        const a = pixelToWorld(state.sheet, points.a), b = pixelToWorld(state.sheet, points.b);
        const needed = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / cmWorld / 10) * 10;
        count = Math.max(30, Math.min(100, needed));
      }
      return { unit: 'cm', unitWorld: cmWorld, count, cmWorld };
    }
    function renderRuler() {
      const focusId = rulerLayer.contains(doc.activeElement) ? doc.activeElement.id : null;
      rulerLayer.replaceChildren();
      rulerLayer.style.display = state.tools.ruler && state.sheet ? '' : 'none';
      if (!state.sheet || !state.tools.ruler) return;
      const unit = screenUnit(), spec = rulerSpec(), length = spec.unitWorld * spec.count;
      const height = Math.max(spec.unitWorld * 0.25, unit * 31), handleY = height + 22 * unit;
      rulerLayer.setAttribute('transform', `translate(${state.ruler.x} ${state.ruler.y}) rotate(${state.ruler.angle})`);
      const body = svg('g', { id: 'realCsecRulerBody', 'data-drag': 'ruler-move', tabindex: 0, role: 'group', 'aria-label': 'Move ruler with arrow keys', class: 'real-csec-tool-body' });
      body.append(svg('rect', { x: 0, y: 0, width: length, height, rx: 3 * unit, fill: 'rgba(255,226,147,.85)', stroke: '#533717', 'stroke-width': 1.5 * unit }));
      let path = '';
      const spacing = spec.unitWorld / unit;
      const divisions = spacing >= 12 ? 10 : spacing >= 5 ? 2 : 1;
      for (let i = 0; i <= spec.count * divisions; i++) {
        const x = i * spec.unitWorld / divisions, tick = (i % divisions === 0 ? 10 : divisions === 10 && i % 5 === 0 ? 7 : 4) * unit;
        path += `M${x},0v${tick}`;
      }
      body.append(svg('path', { d: path, stroke: '#533717', 'stroke-width': unit, fill: 'none', 'pointer-events': 'none' }));
      const labelStep = [1, 2, 5, 10, 20, 30].find(step => step * spacing >= 24) || spec.count;
      for (let i = 0; i <= spec.count; i++) {
        if (i % labelStep && i !== spec.count) continue;
        body.append(svg('text', { x: i * spec.unitWorld, y: 23 * unit, 'text-anchor': i === 0 ? 'start' : i === spec.count ? 'end' : 'middle', 'font-family': 'Arial, sans-serif', 'font-size': 12 * unit, fill: '#35220d', 'pointer-events': 'none' }, String(i)));
      }
      body.append(svg('text', { x: length + 6 * unit, y: 23 * unit, 'text-anchor': 'start', 'font-family': 'Arial, sans-serif', 'font-size': 10 * unit, fill: '#35220d', stroke: '#fff', 'stroke-width': 2 * unit, 'paint-order': 'stroke', 'pointer-events': 'none' }, spec.unit));
      const conversion = spec.cmWorld === null ? '1 km grid' : `1 cm = ${(state.sheet.scaleDenominator / 100000).toLocaleString('en', { maximumFractionDigits: 3 })} km`;
      body.append(svg('text', { x: 0, y: -8 * unit, 'font-family': 'Arial, sans-serif', 'font-size': 11 * unit, fill: '#35220d', stroke: '#fff', 'stroke-width': 3 * unit, 'paint-order': 'stroke', 'pointer-events': 'none' }, conversion));
      rulerLayer.append(body);
      rulerLayer.append(svg('line', { x1: length / 2, y1: height, x2: length / 2, y2: handleY, stroke: '#7d2c21', 'stroke-width': 3 * unit, 'pointer-events': 'none' }));
      const handle = svg('g', { id: 'realCsecRulerRotate', 'data-drag': 'ruler-rotate', tabindex: 0, role: 'slider', 'aria-label': 'Ruler rotation', 'aria-valuemin': 0, 'aria-valuemax': 359, 'aria-valuenow': bearing(state.ruler.angle), 'aria-valuetext': `${bearing(state.ruler.angle)} degrees`, class: 'real-csec-rotation' });
      handle.append(svg('circle', { id: 'realCsecRulerRotateHit', cx: length / 2, cy: handleY, r: 22 * unit, fill: 'transparent' }));
      handle.append(svg('circle', { cx: length / 2, cy: handleY, r: 14 * unit, fill: '#a33628', stroke: '#fff', 'stroke-width': 2 * unit }));
      handle.append(svg('text', { x: length / 2, y: handleY + 5 * unit, 'text-anchor': 'middle', 'font-size': 18 * unit, fill: '#fff', 'pointer-events': 'none' }, '↻'));
      rulerLayer.append(handle);
      restoreFocus(focusId);
    }
    function protractorRadius() {
      return Math.min(115, Math.max(85, viewportSize().width * 0.26)) * screenUnit();
    }
    function renderProtractor() {
      const focusId = protractorLayer.contains(doc.activeElement) ? doc.activeElement.id : null;
      protractorLayer.replaceChildren();
      protractorLayer.style.display = state.tools.protractor && state.sheet ? '' : 'none';
      if (!state.sheet || !state.tools.protractor) return;
      const unit = screenUnit(), radius = protractorRadius(), center = state.protractor;
      protractorLayer.setAttribute('transform', `translate(${center.x} ${center.y})`);
      const body = svg('g', { id: 'realCsecProtractorBody', 'data-drag': 'protractor-move', tabindex: 0, role: 'group', 'aria-label': 'Move protractor with arrow keys', class: 'real-csec-tool-body' });
      body.append(svg('circle', { cx: 0, cy: 0, r: radius, fill: 'rgba(255,255,255,.54)', stroke: '#9c2b25', 'stroke-width': 2 * unit }));
      let path = '';
      for (let degrees = 0; degrees < 360; degrees += 5) {
        const angle = (degrees - 90) * Math.PI / 180, inner = radius - (degrees % 10 === 0 ? 10 : 5) * unit;
        path += `M${Math.cos(angle) * inner},${Math.sin(angle) * inner}L${Math.cos(angle) * radius},${Math.sin(angle) * radius}`;
      }
      body.append(svg('path', { d: path, stroke: '#9c2b25', 'stroke-width': unit, fill: 'none', 'pointer-events': 'none' }));
      for (let degrees = 0; degrees < 360; degrees += 30) {
        const angle = (degrees - 90) * Math.PI / 180, r = radius - 23 * unit;
        body.append(svg('text', { x: Math.cos(angle) * r, y: Math.sin(angle) * r + 4 * unit, 'font-family': 'Arial, sans-serif', 'font-size': 11 * unit, 'font-weight': 'bold', 'text-anchor': 'middle', fill: '#711c19', 'pointer-events': 'none' }, String(degrees).padStart(3, '0')));
      }
      body.append(svg('circle', { cx: 0, cy: 0, r: 4 * unit, fill: '#b72424' }));
      protractorLayer.append(body);
      const angle = (center.angle - 90) * Math.PI / 180, x = Math.cos(angle) * radius, y = Math.sin(angle) * radius;
      const ray = svg('g', { id: 'realCsecBearingRay', 'data-drag': 'protractor-ray', tabindex: 0, role: 'slider', 'aria-label': 'Bearing angle', 'aria-valuemin': 0, 'aria-valuemax': 359, 'aria-valuenow': center.angle, 'aria-valuetext': `${String(center.angle).padStart(3, '0')} degrees`, class: 'real-csec-rotation' });
      ray.append(svg('line', { x1: 0, y1: 0, x2: x, y2: y, stroke: '#c12824', 'stroke-width': 3 * unit, 'pointer-events': 'none' }));
      ray.append(svg('line', { x1: Math.cos(angle) * 18 * unit, y1: Math.sin(angle) * 18 * unit, x2: x, y2: y, stroke: 'transparent', 'stroke-width': 44 * unit, 'pointer-events': 'stroke' }));
      ray.append(svg('circle', { id: 'realCsecBearingHandleHit', cx: x, cy: y, r: 22 * unit, fill: 'transparent' }));
      ray.append(svg('circle', { id: 'realCsecBearingHandle', cx: x, cy: y, r: 10 * unit, fill: '#c12824', stroke: '#fff', 'stroke-width': 2 * unit }));
      protractorLayer.append(ray);
      restoreFocus(focusId);
    }
    function renderGrid() {
      gridLayer.replaceChildren();
      if (!state.sheet || !state.tools.grid) return;
      const { eMin, eMax, nMin, nMax } = state.sheet.grid;
      const centerE = Math.max(eMin, Math.min(eMax - 1, Math.floor((state.view.x + state.view.width / 2) / 100)));
      const centerN = Math.max(nMin, Math.min(nMax - 1, Math.floor(-(state.view.y + state.view.height / 2) / 100)));
      for (let e = eMin; e < eMax; e++) for (let n = nMin; n < nMax; n++) {
        const cell = svg('rect', { x: e * 100, y: -(n + 1) * 100, width: 100, height: 100, fill: 'rgba(243,193,47,.05)', stroke: 'rgba(118,77,12,.38)', 'stroke-width': 1, 'vector-effect': 'non-scaling-stroke', 'data-square': `${gridLabel(e)} ${gridLabel(n)}`, 'data-easting': e, 'data-northing': n, tabindex: e === centerE && n === centerN ? 0 : -1, role: 'button', 'aria-label': `Magnify grid square ${gridLabel(e)} ${gridLabel(n)}`, class: 'real-csec-grid-cell' });
        gridLayer.append(cell);
      }
    }
    function selectSquare(e, n) {
      state.selectedSquare = { e, n };
      const x = e * 100, y = -(n + 1) * 100;
      gridSvg.replaceChildren();
      gridSvg.setAttribute('viewBox', `${x - 20} ${y - 18} 140 150`);
      gridHeading.textContent = `Grid square ${gridLabel(e)} ${gridLabel(n)}`;
      const defs = svg('defs'), clip = svg('clipPath', { id: 'realCsecGridClip' });
      clip.append(svg('rect', { x, y, width: 100, height: 100 }));
      defs.append(clip);
      const crop = svg('g', { 'clip-path': 'url(#realCsecGridClip)' });
      crop.append(imageElement());
      gridSvg.append(defs, crop);
      let path = '';
      for (let tenth = 1; tenth < 10; tenth++) {
        path += `M${x + tenth * 10},${y}v100M${x},${y + tenth * 10}h100`;
        gridSvg.append(svg('text', { x: x + tenth * 10, y: y + 110, 'text-anchor': 'middle', 'font-family': 'Arial, sans-serif', 'font-size': 5.5, fill: '#201a14' }, String(tenth)));
        gridSvg.append(svg('text', { x: x - 6, y: y + 102 - tenth * 10, 'text-anchor': 'middle', 'font-family': 'Arial, sans-serif', 'font-size': 5.5, fill: '#201a14' }, String(tenth)));
      }
      gridSvg.append(svg('path', { d: path, stroke: '#183f62', 'stroke-width': 0.35, fill: 'none' }));
      gridSvg.append(svg('rect', { x, y, width: 100, height: 100, stroke: '#183f62', 'stroke-width': 0.7, fill: 'none' }));
      for (const [tx, ty, label, anchor] of [[x, y + 120, gridLabel(e), 'start'], [x + 100, y + 120, gridLabel(e + 1), 'end'], [x - 12, y + 101, gridLabel(n), 'middle'], [x - 12, y + 2, gridLabel(n + 1), 'middle']]) {
        gridSvg.append(svg('text', { x: tx, y: ty, 'text-anchor': anchor, 'font-family': 'Arial, sans-serif', 'font-size': 6.5, 'font-weight': 'bold', fill: '#201a14' }, label));
      }
      gridPanel.hidden = false;
      gridClose.focus({ preventScroll: true });
    }
    function closeGrid() {
      const wasOpen = !gridPanel.hidden;
      gridPanel.hidden = true;
      state.selectedSquare = null;
      if (wasOpen && state.tools.grid) buttons.grid.focus({ preventScroll: true });
    }
    function ensureToolPosition(name) {
      const tool = state[name], view = state.view;
      if (tool.x < view.x || tool.x > view.x + view.width || tool.y < view.y || tool.y > view.y + view.height) {
        tool.x = view.x + view.width / 2;
        tool.y = view.y + view.height / 2;
        if (name === 'ruler') tool.x = view.x + screenUnit() * 20;
      }
    }
    function setTool(name, enabled) {
      name = ({ sixFigure: 'grid', six: 'grid', 'six-figure': 'grid', key: 'legend' })[name] || name;
      if (!(name in state.tools)) throw new Error(`Unknown map tool: ${name}`);
      if (!state.sheet) return;
      const value = Boolean(enabled);
      if (state.tools[name] === value) return;
      state.tools[name] = value;
      if (name === 'ruler' || name === 'protractor') ensureToolPosition(name);
      if (name === 'grid') {
        if (!value) closeGrid();
        renderGrid();
      }
      if (name === 'legend') {
        if (value) {
          state.legendPreviousView = { ...state.view };
          const region = state.sheet.legendBounds || state.sheet.legendRegion;
          if (region) {
            // Start close enough to read the original printed key. Long legends
            // remain available by panning rather than shrinking every entry.
            const size = viewportSize();
            focusRegion({ x: region.x, y: region.y, width: Math.min(region.width, size.width / 0.75), height: Math.min(region.height, size.height / 0.75) });
          }
          else resetView();
        } else if (state.legendPreviousView) {
          state.view = { ...state.legendPreviousView };
          state.legendPreviousView = null;
        }
      }
      render();
    }
    function resetView() {
      if (!state.sheet) return;
      const bounds = pixelBounds({ x: 0, y: 0, width: state.sheet.width, height: state.sheet.height });
      state.fullView = fitBounds(bounds);
      const grid = state.sheet.grid;
      state.view = fitBounds({ x: grid.eMin * 100, y: -grid.nMax * 100, width: (grid.eMax - grid.eMin) * 100, height: (grid.nMax - grid.nMin) * 100 });
      render();
    }
    function focusRegion(bounds) {
      if (!state.sheet || !bounds) return;
      const region = bounds.world ? bounds : pixelBounds(bounds);
      if (![region.x, region.y, region.width, region.height].every(finite) || region.width <= 0 || region.height <= 0) return;
      state.view = fitBounds(region, 0.08);
      render();
    }
    function zoom(factor, point) {
      if (!state.sheet || !state.fullView) return;
      const current = state.view;
      const width = Math.max(state.fullView.width / 24, Math.min(state.fullView.width * 1.2, current.width / factor));
      const ratio = width / current.width;
      const center = point || { x: current.x + current.width / 2, y: current.y + current.height / 2 };
      state.view = { x: center.x - (center.x - current.x) * ratio, y: center.y - (center.y - current.y) * ratio, width, height: current.height * ratio };
      render();
    }
    function setSheet(sheet) {
      if (!sheet || typeof sheet.source !== 'string' || ![sheet.width, sheet.height].every(value => finite(value) && value > 0) || (sheet.scaleDenominator !== null && (!finite(sheet.scaleDenominator) || sheet.scaleDenominator <= 0))) throw new Error('A topographic source image, dimensions and verified scale or kilometre grid are required.');
      const grid = sheet.grid;
      if (!grid || ![grid.eMin, grid.eMax, grid.nMin, grid.nMax].every(Number.isInteger) || grid.eMax <= grid.eMin || grid.nMax <= grid.nMin || (grid.eMax - grid.eMin) * (grid.nMax - grid.nMin) > 1600) throw new Error('The sheet needs bounded integer grid lines.');
      state.sheet = sheet;
      state.matrix = calibrationMatrix(sheet);
      state.question = null;
      state.tools = { ruler: false, protractor: false, grid: false, legend: false };
      state.selectedSquare = null;
      state.legendPreviousView = null;
      if (state.drag && map.hasPointerCapture(state.drag.pointerId)) map.releasePointerCapture(state.drag.pointerId);
      state.drag = null;
      state.needsFit = !state.active;
      gridPanel.hidden = true;
      instructions.hidden = true;
      imageLayer.replaceChildren(imageElement());
      map.setAttribute('aria-label', `${sheet.name || 'Topographic sheet'} with optional geography tools`);
      resetView();
      state.ruler = { x: state.view.x + screenUnit() * 20, y: state.view.y + state.view.height / 2, angle: 0 };
      state.protractor = { x: state.view.x + state.view.width / 2, y: state.view.y + state.view.height / 2, angle: 0 };
      renderGrid();
      render();
    }
    function setQuestion(question) {
      state.question = question || null;
      renderPoints();
    }
    function setActive(active) {
      state.active = Boolean(active);
      container.hidden = !state.active;
      if (!state.active) {
        if (state.drag && map.hasPointerCapture(state.drag.pointerId)) map.releasePointerCapture(state.drag.pointerId);
        state.drag = null;
        gridPanel.hidden = true;
        instructions.hidden = true;
      } else if (state.sheet) {
        if (state.needsFit) {
          state.needsFit = false;
          resetView();
        }
        const center = { x: state.view.x + state.view.width / 2, y: state.view.y + state.view.height / 2 };
        const aspect = viewportSize().width / viewportSize().height;
        state.view.height = state.view.width / aspect;
        state.view.y = center.y - state.view.height / 2;
        render();
      }
    }
    function reset() {
      if (state.sheet) setSheet(state.sheet);
    }
    function getState() {
      return {
        active: state.active, sheetId: state.sheet?.id || state.sheet?.kind || state.sheet?.name || null,
        tools: { ...state.tools }, view: { ...state.view },
        ruler: { ...state.ruler, length: state.sheet ? rulerSpec().unitWorld * rulerSpec().count : 0, cmWorld: state.sheet ? rulerSpec().cmWorld : null, unit: rulerSpec().unit, count: rulerSpec().count },
        protractor: { ...state.protractor, radius: protractorRadius() },
        selectedSquare: state.selectedSquare ? { ...state.selectedSquare } : null
      };
    }

    map.addEventListener('pointerdown', event => {
      if (!state.sheet || state.drag || !event.isPrimary || event.button !== 0) return;
      const point = screenToWorld(event);
      if (!point) return;
      const part = event.target.closest('[data-drag]');
      const action = part?.getAttribute('data-drag') || 'pan';
      state.drag = { pointerId: event.pointerId, action, start: point, last: point, clientX: event.clientX, clientY: event.clientY, moved: false, cell: event.target.closest('[data-square]'), ruler: { ...state.ruler }, protractor: { ...state.protractor }, view: { ...state.view } };
      if (action === 'ruler-rotate') state.drag.startAngle = Math.atan2(point.y - state.ruler.y, point.x - state.ruler.x) * 180 / Math.PI;
      part?.focus({ preventScroll: true });
      map.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    map.addEventListener('pointermove', event => {
      const drag = state.drag;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const point = screenToWorld(event);
      if (!point) return;
      if (Math.hypot(event.clientX - drag.clientX, event.clientY - drag.clientY) > 5) drag.moved = true;
      if (drag.action === 'pan') {
        const unit = drag.view.width / viewportSize().width;
        state.view.x = drag.view.x - (event.clientX - drag.clientX) * unit;
        state.view.y = drag.view.y - (event.clientY - drag.clientY) * unit;
      } else if (drag.action === 'ruler-move' || drag.action === 'protractor-move') {
        const name = drag.action.startsWith('ruler') ? 'ruler' : 'protractor';
        state[name].x = drag[name].x + point.x - drag.start.x;
        state[name].y = drag[name].y + point.y - drag.start.y;
      } else if (drag.action === 'ruler-rotate') {
        const angle = Math.atan2(point.y - state.ruler.y, point.x - state.ruler.x) * 180 / Math.PI;
        state.ruler.angle = bearing(drag.ruler.angle + angle - drag.startAngle);
      } else if (drag.action === 'protractor-ray') {
        const dx = point.x - state.protractor.x, dy = point.y - state.protractor.y;
        if (Math.hypot(dx, dy) > 12 * screenUnit()) state.protractor.angle = bearing(Math.atan2(dx, -dy) * 180 / Math.PI);
      }
      drag.last = point;
      render();
      event.preventDefault();
    });
    function endPointer(event, cancelled) {
      const drag = state.drag;
      if (!drag || event.pointerId !== drag.pointerId) return;
      state.drag = null;
      if (map.hasPointerCapture(event.pointerId)) map.releasePointerCapture(event.pointerId);
      if (!cancelled && !drag.moved && drag.cell && state.tools.grid) selectSquare(Number(drag.cell.getAttribute('data-easting')), Number(drag.cell.getAttribute('data-northing')));
    }
    map.addEventListener('pointerup', event => endPointer(event, false));
    map.addEventListener('pointercancel', event => endPointer(event, true));
    map.addEventListener('lostpointercapture', event => endPointer(event, true));
    map.addEventListener('wheel', event => {
      event.preventDefault();
      zoom(event.deltaY < 0 ? 1.15 : 1 / 1.15, screenToWorld(event));
    }, { passive: false });
    map.addEventListener('keydown', event => {
      const cell = event.target.closest('[data-square]');
      if (cell) {
        const e = Number(cell.getAttribute('data-easting')), n = Number(cell.getAttribute('data-northing'));
        if (event.key === 'Enter' || event.key === ' ') selectSquare(e, n);
        else if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) {
          const nextE = e + (event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0);
          const nextN = n + (event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0);
          const next = gridLayer.querySelector(`[data-easting="${nextE}"][data-northing="${nextN}"]`);
          if (next) { cell.setAttribute('tabindex', '-1'); next.setAttribute('tabindex', '0'); next.focus(); }
        } else return;
        event.preventDefault();
        return;
      }
      const part = event.target.closest('[data-drag]'), action = part?.getAttribute('data-drag');
      const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
      if (action === 'protractor-ray' || action === 'ruler-rotate') {
        const tool = action === 'protractor-ray' ? state.protractor : state.ruler;
        if (event.key === 'Home') tool.angle = 0;
        else if (event.key === 'End') tool.angle = 359;
        else if (event.key in arrows) tool.angle = bearing(tool.angle + (['ArrowRight', 'ArrowUp'].includes(event.key) ? 1 : -1));
        else return;
        render();
      } else if (action === 'ruler-move' || action === 'protractor-move') {
        if (!(event.key in arrows)) return;
        const tool = action === 'ruler-move' ? state.ruler : state.protractor, step = screenUnit() * (event.shiftKey ? 10 : 1);
        tool.x += arrows[event.key][0] * step;
        tool.y += arrows[event.key][1] * step;
        render();
      } else if (event.key === '+' || event.key === '=') zoom(1.25);
      else if (event.key === '-') zoom(0.8);
      else if (event.key === '0') resetView();
      else if (event.key in arrows) {
        state.view.x += arrows[event.key][0] * state.view.width * 0.06;
        state.view.y += arrows[event.key][1] * state.view.height * 0.06;
        render();
      } else return;
      event.preventDefault();
    });
    container.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        if (!gridPanel.hidden) { closeGrid(); event.preventDefault(); }
        if (!instructions.hidden) { instructions.hidden = true; toolbar.querySelector('[data-action="tutorials"]').focus(); event.preventDefault(); }
      }
    });
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => {
        if (!state.sheet || !state.active) return;
        const cy = state.view.y + state.view.height / 2, size = viewportSize();
        state.view.height = state.view.width * size.height / size.width;
        state.view.y = cy - state.view.height / 2;
        render();
      }).observe(viewport);
    }
    container.hidden = true;
    return { setSheet, setQuestion, setActive, reset, getState, focusRegion, setTool };
  }

  global.RealCsecTools = { mount, pixelToWorld, worldToPixel, calibrationMatrix, WORLD_UNITS_PER_KM };
})(typeof window === 'undefined' ? globalThis : window);
