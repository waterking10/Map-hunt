(function (root) {
  'use strict';

  // Coordinates refer to the original embedded raster, before responsive sizing.
  // Each calibration vector spans one labelled 1,000 m grid interval. Scanned
  // maps must not inherit the adventure SVG's scale or its height units.
  const sheets = [
    {
      id: 'marigot', surveyIndex: 1, name: 'Dominica — Marigot', source: null,
      width: 4800, height: 2708, scaleDenominator: 25000,
      elevationUnit: 'feet', metresPerElevationUnit: 0.3048, contourInterval: 50,
      calibration: {
        origin: { x: 1659, y: 1425, e: 80, n: 20 },
        east: { x: 1868, y: 1425 }, north: { x: 1659, y: 1215 }
      },
      grid: { eMin: 75, eMax: 88, nMin: 15, nMax: 26, kilometresPerSquare: 1 },
      legendBounds: { x: 3540, y: 290, width: 650, height: 1010 },
      provenance: 'Original Dominica sheet: printed 1:25,000; legend states heights in feet and contours V.I. 50 ft; margin states 1000 metre UTM grid. Calibration anchors are intersections 80/20, 81/20 and 80/21.',
      features: {
        a: { id: 'marigot-tr138', label: 'TR 138, Pointe Baptiste', x: 1275, y: 496, elevation: 199, elevationUnit: 'ft' },
        b: { id: 'marigot-tr74', label: 'TR 74, west of Woodford Hill River', x: 1591, y: 1032, elevation: 342, elevationUnit: 'ft' }
      }
    },
    {
      id: 'savanna', surveyIndex: 2, name: 'Jamaica — Savanna-la-Mar', source: null,
      width: 4800, height: 2979, scaleDenominator: null,
      scaleNote: 'Calibrated from the labelled 1 km grid; the supplied scan does not show a printed scale ratio.',
      elevationUnit: 'metres', metresPerElevationUnit: 1, contourInterval: null,
      contourNote: '20 m vertical interval up to 80 m; 40 m thereafter.',
      calibration: {
        origin: { x: 2030, y: 860, e: 18, n: 85 },
        east: { x: 2165, y: 860 }, north: { x: 2030, y: 724 }
      },
      grid: { eMin: 4, eMax: 34, nMin: 70, nMax: 90, kilometresPerSquare: 1 },
      legendBounds: { x: 4290, y: 0, width: 500, height: 2979 },
      provenance: 'Original Savanna-la-Mar scan: numbered 1 km metric grid; legend states contours 20 m V.I. up to 80 m and 40 m thereafter. The scan/PDF omit the scale-ratio margin, so no paper-scale denominator is asserted. Calibration uses the local intersections 18/85, 19/85, 18/86 beside the measured features to limit scan-distortion error.',
      features: {
        a: { id: 'savanna-moreland', label: 'Moreland triangulation station', x: 2092, y: 773, elevation: 279, elevationUnit: 'm' },
        b: { id: 'savanna-spot165', label: '165 m spot height southwest of Upper Rock Spring', x: 2128, y: 520, elevation: 165, elevationUnit: 'm' }
      }
    },
    {
      id: 'speightstown', surveyIndex: 3, name: 'Barbados — Speightstown', source: null,
      width: 4800, height: 2740, scaleDenominator: 10000,
      elevationUnit: 'metres', metresPerElevationUnit: 1, contourInterval: 10,
      calibration: {
        origin: { x: 670, y: 2294, e: 20, n: 80 },
        east: { x: 1213, y: 2294 }, north: { x: 670, y: 1750 }
      },
      grid: { eMin: 20, eMax: 26, nMin: 80, nMax: 84, kilometresPerSquare: 1 },
      legendBounds: { x: 580, y: 2450, width: 3440, height: 280 },
      provenance: 'Original Barbados Sheet 3: printed 1:10,000, HEIGHTS IN METRES and contours V.I. 10 m. Numbered 1 km grid: 20000 mE to 26000 mE, 80000 mN to 84000 mN. Calibration anchors correspond to 20/80, 21/80, 20/81. Source scan is slightly skewed; numeric tolerances account for raster reading.',
      features: {
        a: { id: 'speightstown-s18', label: 'S18, Sailors Gully', x: 2413, y: 539, elevation: 147, elevationUnit: 'm' },
        b: { id: 'speightstown-s19', label: 'S19, north of Rock Dundo', x: 1590, y: 1965, elevation: 51, elevationUnit: 'm' }
      }
    }
  ];

  function sheetFor(id) {
    const sheet = typeof id === 'object' ? id : sheets.find(item => item.id === id);
    if (!sheet) throw new Error(`Unknown real CSEC sheet: ${id}`);
    return sheet;
  }

  function gridPosition(id, point) {
    const { origin, east, north } = sheetFor(id).calibration;
    const ex = east.x - origin.x, ey = east.y - origin.y;
    const nx = north.x - origin.x, ny = north.y - origin.y;
    const determinant = ex * ny - ey * nx;
    const px = point.x - origin.x, py = point.y - origin.y;
    return { e: origin.e + (px * ny - py * nx) / determinant,
      n: origin.n + (ex * py - ey * px) / determinant };
  }

  function gridReference(id, point, figures = 6) {
    const p = gridPosition(id, point);
    if (figures === 4) return String(Math.floor(p.e)).padStart(2, '0') + String(Math.floor(p.n)).padStart(2, '0');
    // Six figures estimate the feature to the nearest 100 m, not its text label.
    return String(Math.round(p.e * 10)).padStart(3, '0') + String(Math.round(p.n * 10)).padStart(3, '0');
  }

  function distanceKm(id, a, b) {
    const start = gridPosition(id, a), end = gridPosition(id, b);
    return Math.hypot(end.e - start.e, end.n - start.n);
  }

  function bearing(id, a, b) {
    const start = gridPosition(id, a), end = gridPosition(id, b);
    return (Math.atan2(end.e - start.e, end.n - start.n) * 180 / Math.PI + 360) % 360;
  }

  const methodHints = {
    legend: ['Find the matching abbreviation or symbol in this sheet’s original key.', 'Compare the full symbol, its colour and any abbreviation; do not guess from the place name.'],
    fourFigure: ['Find the grid square containing the named map symbol.', 'Read the easting on the left first, then the northing below. Keep two digits for each.'],
    sixFigure: ['Locate the named point symbol, rather than the centre of its printed name.', 'Split its grid square into tenths. Read three easting digits, then three northing digits.'],
    distance: ['Measure the straight line between the two marked point centres.', 'Switch the ruler on and align its zero and edge with A and B. Read its displayed units and conversion for this sheet; use the 1 km grid to check ground distance.'],
    bearings: ['A grid bearing is measured clockwise from grid north at the starting point.', 'Switch on the protractor, place its centre on the stated starting point, and rotate the red line towards the destination.'],
    gradient: ['Gradient compares vertical difference with horizontal ground distance.', 'Use the ruler for horizontal distance; express the vertical difference and ground distance in the same units before dividing.'],
    interpretation: ['Find the named area on the original map and inspect the relevant symbols.', 'Support your choice with visible contours, watercourses, roads, buildings or land-cover symbols.']
  };

  function makeQuestion(sheet, id, type, q, answer, options) {
    const skill = options.skill || (type === 'number' ? 'fourFigure' : type === 'six' ? 'sixFigure' : type === 'bearing' ? 'bearings' : type === 'choice' ? 'interpretation' : type);
    const method = methodHints[skill] || methodHints.interpretation;
    const hints = [method[0], method[1], options.focus, options.explanation];
    return { id: `${sheet.id}-${id}`, level: 'Real CSEC Practice', type, q, answer,
      topo: true, realCsec: true, skill, hint: hints[0], hints,
      speech: 'Use the original topographic map and choose any tools you need.', ...options };
  }

  function measuredQuestions(sheet, references) {
    const a = sheet.features.a, b = sheet.features.b;
    const points = [{ ...a, id: 'A', label: `A — ${a.label}` }, { ...b, id: 'B', label: `B — ${b.label}` }];
    const heights = sheet.id === 'marigot' ? 'A is 199 feet and B is 342 feet. Convert feet to metres using 1 ft = 0.3048 m.' : `A is ${a.elevation} m and B is ${b.elevation} m.`;
    return [
      makeQuestion(sheet, 'four-grid', 'number', `Give the four-figure grid reference for ${a.label}.`, references.four, {
        target: { ...a }, provenance: `${sheet.provenance} Named feature symbol A is at source pixel (${a.x}, ${a.y}); its left/bottom grid labels give ${references.four}.`,
        focus: `Locate ${a.label}. The reference describes the whole square, not a precise point.`,
        explanation: `The symbol is in square ${references.four.slice(0, 2)} east, ${references.four.slice(2)} north: ${references.four}.`
      }),
      makeQuestion(sheet, 'six-grid', 'six', `Give a six-figure grid reference for ${b.label}. Estimate to the nearest 100 m.`, references.six, {
        target: { ...b }, provenance: `The point symbol, not its label, is at source pixel (${b.x}, ${b.y}). Affine coordinates give ${references.six}; one tenth of a 1 km square is 100 m.`,
        focus: `Switch on the six-figure grid tool, then select the square containing ${b.label}.`,
        explanation: `Estimate the easting and northing tenths at the point symbol. An approximate reference is ${references.six}.`
      }),
      makeQuestion(sheet, 'distance', 'distance', `What is the straight-line ground distance from A (${a.label}) to B (${b.label})? Give kilometres to two decimal places.`, references.distance, {
        points, tolerance: 0.08, provenance: references.distanceWork,
        focus: 'Measure the point centres. The two original features are marked A and B; do not follow a road or river.',
        explanation: `The calibrated 1 km grid gives approximately ${references.distance.toFixed(2)} km between A and B.`
      }),
      makeQuestion(sheet, 'bearing', 'bearing', `What is the grid bearing of A (${a.label}) from B (${b.label})? Give a three-figure bearing.`, references.bearing, {
        points, tolerance: 5, provenance: references.bearingWork,
        focus: 'The bearing starts at B, not at A. Align north with a vertical kilometre-grid line, not the map’s magnetic-north arrow.',
        explanation: `Clockwise from grid north at B towards A gives approximately ${String(references.bearing).padStart(3, '0')}°.`
      }),
      makeQuestion(sheet, 'gradient', 'gradient', `Calculate the average gradient between A and B as 1:n. ${heights} Use the straight-line horizontal ground distance.`, references.gradient, {
        points, tolerance: references.gradientTolerance, provenance: references.gradientWork,
        focus: sheet.id === 'marigot' ? 'The height difference is 143 ft. Convert it to metres before comparing it with ground distance in metres.' : `Subtract the mapped heights: the vertical difference is ${Math.abs(a.elevation - b.elevation)} m.`,
        explanation: references.gradientExplanation
      })
    ];
  }

  const content = {
    marigot: {
      numeric: { four: '7824', six: '797219', distance: 2.97, bearing: 329, gradient: 68, gradientTolerance: 3,
        distanceWork: 'TR138: E78.162679 N24.423810; TR74: E79.674641 N21.871429. sqrt(1.511962² + 2.552381²) = 2.966593 km.',
        bearingWork: 'B→A: ΔE=-1.511962 km, ΔN=+2.552381 km; clockwise atan2(ΔE,ΔN)=329.358642°.',
        gradientWork: 'Mapped station heights 199 ft and 342 ft; difference 143 ft × 0.3048 = 43.5864 m. 2966.593 m / 43.5864 m = 68.0624.',
        gradientExplanation: '342 − 199 = 143 ft = 43.5864 m. About 2,967 m ÷ 43.5864 m gives an average gradient of approximately 1:68.' },
      choices: [
        ['key-sch', 'Using the original key, what does Sch identify on the Dominica sheet?', ['School', 'Police station', 'Church', 'Post office'], 'School', 'legend', 'The right-hand key explicitly lists School with Sch.', 'Find Sch beside a building symbol in the original key.'],
        ['key-height', 'The original key says “Contours V.I. 50 ft”. What does this mean?', ['Adjacent contours differ in height by 50 feet', 'Adjacent contours differ in height by 50 metres', 'Adjacent contours differ in height by 100 feet', 'Adjacent contours differ in height by 100 metres'], 'Adjacent contours differ in height by 50 feet', 'legend', 'V.I. is vertical interval. This sheet uses feet for heights, and a 50-foot contour interval.', 'Read the height-unit statement directly above the contour sample.'],
        ['relief', 'Why are several valleys west of Woodford Hill difficult places for building a wide, level road?', ['Closely spaced contours indicate steep valley sides', 'The valleys are broad, level coastal plains throughout', 'The valleys have only widely spaced contours', 'The coastal main road crosses every western ridge directly'], 'Closely spaced contours indicate steep valley sides', 'interpretation', 'Closely packed contours west of Woodford Hill show steep slopes, making a wide, level route more difficult.', 'Inspect the contour spacing around Hodges River and the valleys inland.'],
        ['drainage', 'Which map evidence best supports the statement that streams have cut valleys in the Marigot area?', ['Watercourses follow low ground where contours bend upstream', 'Watercourses follow ridges where contours bend downhill', 'Parish boundaries alone identify the routes of every stream', 'Contour spacing alone establishes the direction of stream flow'], 'Watercourses follow low ground where contours bend upstream', 'interpretation', 'Mapped watercourses occupy valleys; the contour bends point up the valleys towards higher ground.', 'Follow one labelled watercourse inland and compare its route with the contour bends.'],
        ['settlement', 'Which pattern is best supported by buildings around Wesley and Marigot?', ['Many buildings cluster beside the main coastal road', 'Most buildings occupy the steepest western summits', 'Buildings are evenly dispersed across the plantations and valleys', 'A continuous built-up belt covers every bay and inland ridge'], 'Many buildings cluster beside the main coastal road', 'interpretation', 'The original sheet shows concentrations of building symbols along the coastal road through Wesley and Marigot.', 'Compare the building symbols near the coastal road with the steep western interior.'],
        ['land-use', 'The key labels C as coconut cultivation. What does the repeated C in pale-green areas near the northeastern coast indicate?', ['Coconut cultivation', 'Mixed cultivation without a named crop', 'Forest reserve', 'Scrub'], 'Coconut cultivation', 'legend', 'The original key labels cultivation and plantation, C—Coconut; this symbol occurs in the coastal cultivated areas.', 'Find the C—Coconut entry, then match it to the map.'],
        ['evidence', 'Which evidence would be most useful when explaining why roads wind through the inland hills?', ['Contour spacing and the shape of valleys', 'Land-use colours without considering relief', 'Settlement names without considering their location', 'The magnetic-north angle without considering terrain'], 'Contour spacing and the shape of valleys', 'interpretation', 'Contours and valleys show the relief that a road route must negotiate.', 'Relate a winding road to nearby slopes and valleys.']
      ]
    },
    savanna: {
      numeric: { four: '1885', six: '187875', distance: 1.88, bearing: 188, gradient: 16.5, gradientTolerance: 2,
        distanceWork: 'Moreland: E18.459259 N85.639706; spot165: E18.725926 N87.500000. sqrt(0.266667²+1.860294²)=1.879310 km.',
        bearingWork: 'B→A: ΔE=-0.266667 km, ΔN=-1.860294 km; clockwise grid bearing188.157578°.',
        gradientWork: 'Moreland station 279 m and labelled photogrammetric spot 165 m; vertical difference 114 m. 1879.310 m / 114 m = 16.4852.',
        gradientExplanation: '279 − 165 = 114 m. About 1,879 m ÷ 114 m gives approximately 1:16.5.' },
      choices: [
        ['key-hc', 'Use the abbreviation list. What does HC identify on this Jamaican sheet?', ['Health Centre', 'Hotel Compound', 'Historic Church', 'Harbour Control'], 'Health Centre', 'legend', 'The original abbreviation list expands HC as Health Centre.', 'Look for HC in the abbreviations below the key.'],
        ['key-contours', 'How does the contour interval change above 80 m according to the original key?', ['It changes from 20 m to 40 m', 'It changes from 40 m to 20 m', 'It is 20 m for index contours and 40 m for intermediate contours', 'It remains 40 m at all elevations'], 'It changes from 20 m to 40 m', 'legend', 'The key states “Contours 20 m V.I. up to 80 m and 40 m V.I. thereafter”. Do not assume one interval throughout this sheet.', 'Read the complete sentence beside the contour sample.'],
        ['wetland', 'Which evidence identifies the Great Morass east of Long Bay as wetland?', ['The marsh or swamp pattern matches the key', 'Its fill matches only the pond or lake sample', 'Its pattern matches only trees and scrub', 'Its pattern matches only the mangrove sample'], 'The marsh or swamp pattern matches the key', 'interpretation', 'The blue wetland pattern in the Great Morass matches the original marsh or swamp legend sample.', 'Compare the Great Morass pattern with the original key, rather than using its name alone.'],
        ['relief', 'Which comparison of relief is best supported by the map?', ['The Moreland/Jerusalem hills have denser contours than the coastal wetlands', 'Both areas have closely spaced contours throughout', 'The Great Morass is steeper because it has more mapped water features', 'Equal contour intervals mean the hills and wetlands have equal slopes'], 'The Moreland/Jerusalem hills have denser contours than the coastal wetlands', 'interpretation', 'The inland hills around Moreland and Jerusalem have much denser contour patterns than the low coastal wetlands.', 'Compare contour density around the marked Moreland station with the Great Morass.'],
        ['land-use', 'What is the main mapped use of the broad yellow areas around Frome and the inland plain?', ['Sugar cane plantation', 'Pasture', 'Banana plantation', 'Mixed or scattered cultivation'], 'Sugar cane plantation', 'legend', 'The original key identifies the yellow fill as sugar cane plantation; extensive yellow areas surround Frome and the plain.', 'Match the yellow fill to the original land-use key.'],
        ['settlement', 'What best describes mapped settlement at Grange Hill?', ['A built-up centre with buildings extending along roads', 'Widely spaced buildings without a central built-up cluster', 'A coastal ribbon with no inland road branches', 'Concentric settlement around a single isolated summit'], 'A built-up centre with buildings extending along roads', 'interpretation', 'Built-up colouring and building symbols cluster at Grange Hill and follow connected roads.', 'Inspect the built-up colour and the arrangement of roads around Grange Hill.'],
        ['drainage', 'Which explanation best connects the lower Cabarita River plain with its mapped environment?', ['Low relief and many water/wetland features favour drainage and flooding concerns', 'The plantation fill proves that rainfall drains away without flooding', 'The lower plain has steeper contour slopes than the surrounding hills', 'A straight river section proves that flooding cannot occur downstream'], 'Low relief and many water/wetland features favour drainage and flooding concerns', 'interpretation', 'The lower Cabarita plain has little contour relief and numerous watercourses, ponds and wetlands; these are relevant evidence when discussing drainage and flood risk.', 'Use both relief and mapped water features; avoid claiming that a land-use colour alone proves flood safety.']
      ]
    },
    speightstown: {
      numeric: { four: '2383', six: '217806', distance: 3.03, bearing: 30, gradient: 32, gradientTolerance: 2,
        distanceWork: 'S18: E23.209945 N83.226103; S19: E21.694291 N80.604779. sqrt(1.515654²+2.621324²)=3.027960 km.',
        bearingWork: 'B→A: ΔE=+1.515654 km, ΔN=+2.621324 km; clockwise grid bearing30.036575°.',
        gradientWork: 'S18 station 147 m and S19 station 51 m give vertical difference 96 m. 3027.960 m / 96 m = 31.5413, rounded 1:32.',
        gradientExplanation: '147 − 51 = 96 m. About 3,028 m ÷ 96 m gives approximately 1:32.' },
      choices: [
        ['key-swp', 'Using the original abbreviation list, what does SwP identify on this Barbados sheet?', ['Swimming pool', 'Swamp', 'Water pump', 'Water spring'], 'Swimming pool', 'legend', 'The abbreviation list at the bottom right explicitly labels Swimming Pool—SwP.', 'Find SwP in the abbreviation list; a similar-looking land-cover symbol can mean something else.'],
        ['key-heights', 'Which statement correctly describes this sheet’s scale and height units?', ['Printed scale 1:10,000; heights in metres', 'Printed scale 1:10,000; heights in feet', 'Printed scale 1:25,000; heights in metres', 'Printed scale 1:50,000; heights in metres'], 'Printed scale 1:10,000; heights in metres', 'legend', 'The title and scale bar say 1:10,000 and the bottom margin says HEIGHTS IN METRES.', 'Read both the scale-ratio title and the height-unit statement above the key.'],
        ['coastal-site', 'Which evidence best explains why much of Speightstown lies along the western coastal strip?', ['Relatively low coastal land and a north–south road with many buildings', 'The largest continuous built-up area occupies the highest inland summits', 'Buildings mainly follow parish boundaries rather than roads', 'Every inland plantation has a denser built-up area than the coastal town'], 'Relatively low coastal land and a north–south road with many buildings', 'interpretation', 'Building symbols follow the north–south coastal road on lower land around Speightstown, while heights generally increase inland.', 'Compare the town’s buildings, coastal road and inland height pattern.'],
        ['gully', 'Which evidence is most useful for identifying the route of Sailors Gully?', ['The named valley and the way contours bend around its low ground', 'Contour spacing without considering the direction of contour bends', 'The parish boundary alone, because it follows every gully', 'The magnetic-north arrow, which directly shows the gully’s flow direction'], 'The named valley and the way contours bend around its low ground', 'interpretation', 'Sailors Gully is labelled near S18; surrounding contour shapes show its valley route.', 'Locate the named gully near S18 and examine adjacent contours.'],
        ['land-use', 'Which statement about mapped land use inland of Speightstown is best supported?', ['Cultivation and named plantations occur among roads and smaller settlements', 'Continuous dense built-up land connects all the named plantations', 'All cultivation is confined to land west of the coastal road', 'The named plantations occupy only the steep coastal cliffs'], 'Cultivation and named plantations occur among roads and smaller settlements', 'interpretation', 'The sheet labels plantations such as Warleigh, Rock and Mangrove and shows cultivation symbols between roads and settlements.', 'Find named plantations and compare their surroundings with the built-up coastal town.'],
        ['contour-interval', 'What vertical difference separates two consecutive ordinary contours on this sheet?', ['10 m', '20 m', '50 m', '100 m'], '10 m', 'legend', 'The contour sample in the bottom key states V.I. 10 m.', 'Use the contour sample, not the horizontal1km grid spacing.'],
        ['route', 'Which evidence would most help compare a direct walking route inland with a route following an existing road?', ['Slope, gullies, road continuity and settlement access', 'The shortest straight line while ignoring contours', 'Parish boundaries and place-name length only', 'The scale ratio alone, without examining the proposed route'], 'Slope, gullies, road continuity and settlement access', 'interpretation', 'Contours and gullies indicate terrain obstacles, while mapped roads and settlements indicate possible access routes. A map does not establish public rights of access.', 'Compare terrain and mapped access together; a straight line is not automatically an easy or permitted route.']
      ]
    }
  };

  function questions(id) {
    const sheet = sheetFor(id), bank = content[sheet.id];
    const keyQuestions = bank.choices.map(([qid, q, choices, answer, skill, explanation, focus]) => {
      // Keep answer positions varied without making the question catalogue random.
      const offset = [...`${sheet.id}-${qid}`].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % choices.length;
      const orderedChoices = [...choices.slice(offset), ...choices.slice(0, offset)];
      return makeQuestion(sheet, qid, 'choice', q, answer, { choices: orderedChoices, skill, explanation, focus,
        provenance: `${sheet.provenance} ${explanation}` });
    });
    const measured = measuredQuestions(sheet, bank.numeric);
    // Begin with the original key, then practise measurement before interpretation.
    return JSON.parse(JSON.stringify([...keyQuestions.slice(0, 2), ...measured, ...keyQuestions.slice(2)]));
  }

  // Dedicated actual map features reserved for worked examples; never assessed.
  const training = {
    sheetId: 'marigot',
    a: { id: 'training-a', label: 'Training A — TR76', x: 1825, y: 825, elevation: 182, elevationUnit: 'ft' },
    b: { id: 'training-b', label: 'Training B — TR127', x: 820, y: 1468, elevation: 951, elevationUnit: 'ft' },
    four: '8022', six: '808229', distance: 5.700702971646425,
    bearing: 237.51287786707599, gradient: 24.321318256173548,
    verticalMetres: 234.3912,
    provenance: 'Closeups of the original Marigot image show TR76 at 182 ft and TR127 at 951 ft. Their symbols are at(1825,825)/(820,1468). Difference 769 ft × 0.3048 = 234.3912 m. Ground distance 5.700703 km, gradient 1:24.3213. These features are excluded from all 36 scored questions. Other teaching markers may be placed at explicitly unscored grid positions after checking numeric separation from the full game catalogue.'
  };
  sheets[0].training = training;

  const api = { sheets, sheetFor, questions, allQuestions: () => sheets.flatMap(sheet => questions(sheet.id)),
    gridPosition, gridReference, distanceKm, bearing, training };
  root.RealCsecContent = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
