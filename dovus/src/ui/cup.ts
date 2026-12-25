/** Logonun altı kanadı, dövüşçülerin renkleriyle. */
const BLADES: [string, string][] = [
  ['#f2571e', '90,15 123,33 155,52 125,67 104,89 102,57'],
  ['#ffc928', '159,60 160,97 159,134 132,115 102,109 128,91'],
  ['#a8703a', '155,142 123,161 90,179 93,146 84,117 112,131'],
  ['#22b79c', '82,179 49,161 17,142 47,127 68,105 70,137'],
  ['#2a7be0', '13,134 12,97 13,60 40,79 70,85 44,103'],
  ['#cfebfa', '17,52 49,33 82,15 79,48 88,77 60,63'],
];
/** Kupanın yüzeyleri: her birinin ışığı ayrıdır. */
const FACES: [string, string][] = [
  ['#f7cf5e', '44,26 78,26 82,128 80,128 54,92'],
  ['#ffe08a', '78,26 122,26 118,128 82,128'],
  ['#d99a26', '122,26 156,26 146,92 120,128 118,128'],
  ['#ffedb3', '38,10 162,10 157,27 43,27'],
  ['#e9b440', '88,128 112,128 107,160 93,160'],
  ['#b97c18', '100,128 112,128 107,160 100,160'],
  ['#f7cf5e', '74,160 126,160 138,178 62,178'],
  ['#d99a26', '100,160 126,160 138,178 100,178'],
  ['#3b2a1c', '54,178 146,178 150,204 50,204'],
  ['#5a412c', '54,178 146,178 147,184 53,184'],
];
const shape = ([fill, points]: [string, string]) => `<polygon fill="${fill}" points="${points}"/>`;

/** Turnuvanın kupası. Logo gibi düz yüzeylerden çizilmiştir. */
export const CUP = `<svg viewBox="0 0 200 208" role="img" aria-label="Kupa">
<path d="M46 36 14 42 22 86 58 100M154 36l32 6-8 44-36 14" fill="none" stroke="#e9b440" stroke-width="11" stroke-linejoin="bevel"/>
${FACES.map(shape).join('')}
<circle cx="100" cy="72" r="33" fill="#2a1d14" fill-opacity=".82"/>
<g transform="translate(67.2 35) scale(.38)">${BLADES.map(shape).join('')}</g>
</svg>`;
