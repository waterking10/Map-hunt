// Independent transcription of the original map labels and the reviewed source
// pixels. These fixtures do not read the application's question answers.
// Evidence: original Dominica Marigot, Savanna La Mar and Speightstown PDFs;
// independently reviewed crops are in test-results/real-csec-map-evidence.
const CASES = [
  {
    id: 'marigot', name: 'Dominica — Marigot', mapIndex: 0,
    a: { x: 1275, y: 496, heightMetres: 199 * 0.3048 },
    b: { x: 1591, y: 1032, heightMetres: 342 * 0.3048 },
    distanceKm: 2.9665934632750246, bearing: 329.3586420279662, gradient: 68.0623649412437,
    printedScale: 25000, origin: { x: 1659, y: 1425, e: 80, n: 20 },
    east: { x: 1868, y: 1425 }, north: { x: 1659, y: 1215 },
    answers: [
      ['key-sch', 'School'],
      ['key-height', 'Adjacent contours differ in height by 50 feet'],
      ['four-grid', '7824'], ['six-grid', '797219'], ['distance', '2.97'],
      ['bearing', '329'], ['gradient', '1:68'],
      ['relief', 'Closely spaced contours indicate steep valley sides'],
      ['drainage', 'Watercourses follow low ground where contours bend upstream'],
      ['settlement', 'Many buildings cluster beside the main coastal road'],
      ['land-use', 'Coconut cultivation'],
      ['evidence', 'Contour spacing and the shape of valleys']
    ]
  },
  {
    id: 'savanna', name: 'Jamaica — Savanna-la-Mar', mapIndex: 1,
    a: { x: 2092, y: 773, heightMetres: 279 },
    b: { x: 2128, y: 520, heightMetres: 165 },
    distanceKm: 1.8793097975755237, bearing: 188.15757828748343, gradient: 16.48517366294319,
    printedScale: null, origin: { x: 2030, y: 860, e: 18, n: 85 },
    east: { x: 2165, y: 860 }, north: { x: 2030, y: 724 },
    answers: [
      ['key-hc', 'Health Centre'],
      ['key-contours', 'It changes from 20 m to 40 m'],
      ['four-grid', '1885'], ['six-grid', '187875'], ['distance', '1.88'],
      ['bearing', '188'], ['gradient', '1:16.5'],
      ['wetland', 'The marsh or swamp pattern matches the key'],
      ['relief', 'The Moreland/Jerusalem hills have denser contours than the coastal wetlands'],
      ['land-use', 'Sugar cane plantation'],
      ['settlement', 'A built-up centre with buildings extending along roads'],
      ['drainage', 'Low relief and many water/wetland features favour drainage and flooding concerns']
    ]
  },
  {
    id: 'speightstown', name: 'Barbados — Speightstown', mapIndex: 2,
    a: { x: 2413, y: 539, heightMetres: 147 },
    b: { x: 1590, y: 1965, heightMetres: 51 },
    distanceKm: 3.0279602726086727, bearing: 30.036574945462576, gradient: 31.541252839673675,
    printedScale: 10000, origin: { x: 670, y: 2294, e: 20, n: 80 },
    east: { x: 1213, y: 2294 }, north: { x: 670, y: 1750 },
    answers: [
      ['key-swp', 'Swimming pool'],
      ['key-heights', 'Printed scale 1:10,000; heights in metres'],
      ['four-grid', '2383'], ['six-grid', '217806'], ['distance', '3.03'],
      ['bearing', '030'], ['gradient', '1:32'],
      ['coastal-site', 'Relatively low coastal land and a north–south road with many buildings'],
      ['gully', 'The named valley and the way contours bend around its low ground'],
      ['land-use', 'Cultivation and named plantations occur among roads and smaller settlements'],
      ['contour-interval', '10 m'],
      ['route', 'Slope, gullies, road continuity and settlement access']
    ]
  }
];

module.exports = { CASES };
