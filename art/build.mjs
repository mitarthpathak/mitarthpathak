#!/usr/bin/env node
// Draws the link buttons and the Experience panel in the README.
//
//   edit art/profile.json, then:  node art/build.mjs
//
// No dependencies. Lettering is stored as outlines (glyphs.json), so the SVGs look the same
// on every device and call no outside service.

import { readFileSync, writeFileSync } from 'node:fs';

const art = new URL('./', import.meta.url);
const profile = JSON.parse(readFileSync(new URL('profile.json', art)));
const type = JSON.parse(readFileSync(new URL('glyphs.json', art)));

// ---------------------------------------------------------------- colour

// The banner's own syntax colours, and the navy of the hoodie.
const MINT = '#a8edb0', AMBER = '#fbd25f', PAPER = '#ffffff', HAZE = '#bfcdfb', MIST = '#d3e0ff', NIGHT = '#050a24';
const PAC = '#ffd90f', SCARED = '#2b3bea', GHOSTS = ['#f0312b', '#19d8ea'];

function oklch(l, c, h) {
  const a = c * Math.cos((h * Math.PI) / 180), b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return '#' + [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ].map((linear) => {
    const v = Math.min(1, Math.max(0, linear));
    const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.round(s * 255).toString(16).padStart(2, '0');
  }).join('');
}
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (t) => Math.min(1, Math.max(0, t));

// ---------------------------------------------------------------- lettering

const num = (n) => String(Math.round(n * 100) / 100);
const measure = (text, size) => ([...text].length * type.advance * size) / 1000;

// The banner says everything as  Verb ("string")
const call = ([verb, string]) => [[verb, MINT], [' (', PAPER], [`"${string}"`, AMBER], [')', PAPER]];

// Each file carries only the letters it uses.
class Lettering {
  #used = new Map();

  write(runs, x, y, size, weight = 'bold') {
    let at = 0, out = '';
    for (const [text, fill] of runs) {
      for (const ch of text) {
        if (ch !== ' ') out += `<use href="#${this.#ref(ch, weight)}" x="${Math.round(at)}" fill="${fill}"/>`;
        at += type.advance;
      }
    }
    return `<g transform="translate(${num(x)} ${num(y)}) scale(${size / 1000})">${out}</g>`;
  }

  #ref(ch, weight) {
    const d = type[weight][ch];
    if (!d) throw new Error(`art/glyphs.json has no outline for "${ch}"`);
    if (!this.#used.has(weight + ch)) this.#used.set(weight + ch, { id: 'g' + this.#used.size.toString(36), d });
    return this.#used.get(weight + ch).id;
  }

  get defs() {
    return [...this.#used.values()].map(({ id, d }) => `<path id="${id}" d="${d}"/>`).join('');
  }
}

// ---------------------------------------------------------------- shapes

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The banner's triangles. `shade` turns a triangle's centre into a layer and a colour.
function mosaic(w, h, row, seed, shade) {
  const side = row / Math.sin(Math.PI / 3), rand = random(seed), layers = new Map();
  for (let j = 0; j * row < h; j++) {
    for (let i = -2; (i * side) / 2 < w; i++) {
      const x = (i * side) / 2, y = j * row, up = (i + j) % 2 === 0;
      const hit = shade(x + side / 2, y + row * (up ? 0.62 : 0.38), rand());
      if (!hit) continue;
      const colours = layers.get(hit[0]) ?? layers.set(hit[0], new Map()).get(hit[0]);
      colours.set(hit[1], (colours.get(hit[1]) ?? '')
        + (up ? `M${num(x)} ${num(y + row)}l${num(side / 2)}-${row} ${num(side / 2)} ${row}z` : `M${num(x)} ${num(y)}h${num(side)}l-${num(side / 2)} ${row}z`));
    }
  }
  return [...layers].sort(([a], [b]) => a - b).map(([layer, colours]) => [layer,
    [...colours].map(([c, d]) => `<path fill="${c}" stroke="${c}" stroke-width=".7" d="${d}"/>`).join('')]);
}

const dot = (x, y, r, attrs = '') => `<circle cx="${num(x)}" cy="${num(y)}" r="${num(r)}"${attrs}/>`;

function ghost(r, fill, scared) {
  const wave = Array.from({ length: 6 }, (_, i) => `l${num(-r / 3)} ${num((i % 2 ? 0.3 : -0.3) * r)}`).join('');
  const body = `<path fill="${fill}"${scared ? ' stroke="#c4d2ff" stroke-width="1.4"' : ''} d="M${-r} 0A${r} ${r} 0 0 1 ${r} 0V${r}${wave}z"/>`;
  if (scared) {
    const zigzag = [-1, 1, -1, 1, -1].map((s) => `l${num(r * 0.24)} ${num(s * r * 0.2)}`).join('');
    return body + `<g fill="#ffd9c2">${dot(-r * 0.36, -r * 0.2, r * 0.15)}${dot(r * 0.36, -r * 0.2, r * 0.15)}</g>`
      + `<path fill="none" stroke="#ffd9c2" stroke-width="${num(r * 0.13)}" stroke-linejoin="round" d="M${num(-r * 0.6)} ${num(r * 0.42)}${zigzag}"/>`;
  }
  return body + [-0.48, 0.32].map((x) =>
    `<ellipse cx="${num(x * r)}" cy="${num(-0.15 * r)}" rx="${num(0.27 * r)}" ry="${num(0.34 * r)}" fill="#fff"/>` +
    dot((x - 0.12) * r, -0.1 * r, 0.15 * r, ' fill="#1b2fd6"')).join('');
}

// Pixel shades. # frame, + lens, o glint
const SHADES = [
  '##########################',
  '##########################',
  '..##oo++++##....##oo++++##',
  '..###oo+++##....###oo+++##',
  '...###oo+###.....###oo+###',
  '....#######.......#######.',
];
function shades(p) {
  const fills = { '#': '#0a0d18', '+': '#141b33', o: '#f4f7ff' }, d = { '#': '', '+': '', o: '' };
  SHADES.forEach((line, y) => {
    for (const { 0: run, index } of line.matchAll(/#+|\++|o+/g)) d[run[0]] += `M${num(index * p)} ${num(y * p)}h${num(run.length * p)}v${num(p)}h${num(-run.length * p)}z`;
  });
  return Object.entries(d).map(([k, path]) => `<path fill="${fills[k]}" d="${path}"/>`).join('');
}

// ---------------------------------------------------------------- files

const written = [];

// `still` always applies. `motion` is dropped for people who ask their system for less of it.
function save(name, w, h, title, { ink, defs = '', still = '', motion = '', body }) {
  const css = still + (motion && `@media (prefers-reduced-motion:no-preference){${motion}}`);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">`
    + `<title>${title.replace(/&/g, '&amp;')}</title>${css && `<style>${css}</style>`}<defs>${ink.defs}${defs}</defs>${body}</svg>\n`;
  writeFileSync(new URL(`../assets/${name}.svg`, art), svg);
  written.push([name, svg.length]);
}

const rounded = (inner, w, h, r, inset = 0) =>
  `<clipPath id="card"><rect x="${inset}" y="${inset}" width="${w - 2 * inset}" height="${h - 2 * inset}" rx="${r}"/></clipPath><g clip-path="url(#card)">${inner}</g>`;

function link({ id, label, primary }) {
  const w = 122, h = 36, size = 13, arrow = 7, gap = 7, ink = new Lettering();
  const text = measure(label, size), x = (w - text - gap - arrow) / 2;
  const colour = primary ? '#1d1a05' : PAPER;
  const fill = primary ? `<rect width="${w}" height="${h}" fill="${AMBER}"/>`
    : mosaic(w, h, h, label.length * 13, (tx, ty, n) => [0, oklch(mix(0.35, 0.475, clamp(0.1 + 0.55 * (tx / w) + (n - 0.5) * 0.62)), 0.185, 258)])[0][1];
  const body = rounded(fill, w, h, 16, 2) + ink.write([[label, colour]], x, h / 2 + 4, size)
    + `<path d="M${num(x + text + gap)} ${h / 2 + 3.5}l${arrow}-${arrow}m-${arrow - 1.5} 0h${arrow - 1.5}v${arrow - 1.5}" fill="none" stroke="${primary ? colour : AMBER}" stroke-width="1.7"/>`;
  save(`link-${id}`, w, h, label, { ink, body });
}

// ---------------------------------------------------------------- experience

// The same scene for three widths. README.md picks one; the words stay readable in each and none
// is taller than it has to be. `hero` is x, y and radius; `letters` is where long lines break.
const LAYOUTS = {
  'experience': { w: 840, h: 205, row: 41, big: 27, small: 18, left: 30, top: 41, gap: 38, letters: 60, hero: [668, 90, 55], reach: 262, place: 'under', ghosts: 2, near: 42 },
  'experience-tablet': { w: 540, h: 225, row: 45, big: 24, small: 17, left: 24, top: 41, gap: 38, letters: 60, hero: [458, 74, 45], reach: 235, place: 'right', ghosts: 1, near: 15 },
  'experience-phone': { w: 410, h: 360, row: 45, big: 25, small: 17, left: 22, top: 44, gap: 46, letters: 25, hero: [325, 246, 56], reach: 215, place: 'left', ghosts: 1, near: 13 },
};

// Breaks a line at spaces so that no part is longer than `max` letters.
const wrap = (text, max) => text.split(' ').reduce((lines, word) => {
  const last = lines[lines.length - 1];
  if (last !== undefined && [...last, ' ', ...word].length <= max) lines[lines.length - 1] = `${last} ${word}`;
  else lines.push(word);
  return lines;
}, []);

function jobs(ink, { w, h, big, small, left, top, gap, letters, hero: [cx], place }) {
  let out = '', y = top;
  for (const { call: name, role, when, aside, now } of profile.experience) {
    out += ink.write(call(name), left, y, big);
    const facts = `${role} · ${when}`;
    const lines = [
      ...(facts.length > letters ? [role, when] : [facts]).map((line) => [line, PAPER, 'regular']),
      ...wrap(aside, letters).map((line) => [line, HAZE, 'italic']),
    ];
    lines.forEach(([line, fill, weight], i) => {
      y += small * (i ? 1.36 : 1.5);
      out += ink.write([[line, fill]], left, y, small, weight);
    });
    if (now) {
      const end = left + measure(lines.at(-1)[0], small) + 5;
      out += `<rect class="cursor" x="${num(end)}" y="${num(y - small * 0.72)}" width="${num(small * 0.55)}" height="${num(small * 0.9)}" fill="${AMBER}"/>`;
    }
    y += gap;
  }
  const size = 13, long = measure(profile.place, size);
  const x = { left, right: w - left - long, under: cx - long / 2 }[place];
  return out + ink.write([[profile.place, MIST]], x, h - 14, size, 'regular');
}

// Pac-Man in shades, minding his own business. Ghosts sneak up behind him, feel the aura, turn blue
// and leave. He does not look round.
function experience(name) {
  const layout = LAYOUTS[name], { w, h, row, hero: [cx, cy, r], reach, ghosts, near } = layout;
  const ink = new Lettering(), rings = 7;

  // The night, and on top of it the light he gives off: rings of triangles that swell one after another.
  const night = mosaic(w, h, row, 11, (x, y, n) => [0, oklch(mix(0.19, 0.27, 0.25 + 0.5 * (x / w) + (n - 0.5) * 0.7), 0.055, 268)]);
  const aura = mosaic(w, h, row, 7, (x, y, n) => {
    const d = Math.max(0, Math.hypot(x - cx, y - cy) / reach + (n - 0.5) * 0.2);
    return d < 1 && [Math.floor(d * rings), oklch(mix(0.68, 0.235, d ** 0.72), mix(0.19, 0.06, d ** 1.3), mix(255, 267, d))];
  });

  // Loose triangles that rise around him. Where the words sit close, they hug him.
  const rand = random(4), spread = layout.place === 'under' ? 1.3 : 0.2;
  const shards = Array.from({ length: 14 }, (_, i) => {
    const x = cx + r * (i % 2 ? 0.75 + rand() * 1.3 : -0.75 - rand() * spread);
    const y = cy + r * (0.5 + rand() * 0.7), a = 3 + rand() * 4.5, time = 3.4 + rand() * 3;
    return `<g transform="translate(${num(x)} ${num(y)})"><path class="shard" style="animation-duration:${num(time)}s;animation-delay:${num(-rand() * time)}s"`
      + ` fill="${['#e4f1ff', '#9fd0ff', '#5da9ff'][i % 3]}" d="M0-${num(a)}L${num(a * 0.95)} ${num(a * 0.7)}H${num(-a * 0.95)}z"/></g>`;
  }).join('');

  const small = r * 0.28, crowd = GHOSTS.slice(0, ghosts).map((colour, i) =>
    `<g transform="translate(${num(cx + r + near + i * small * 2.35)} ${num(cy + r - small - 2)})"><g class="bold">${ghost(small, colour)}</g>`
    + `<g class="blue"><g class="shiver">${ghost(small, SCARED, true)}</g></g></g>`).join('');

  // The halves overlap by a hair so no seam shows when he shuts his mouth.
  const half = (sweep, sign) => `M${r} 0A${r} ${r} 0 0 ${sweep} ${-r} 0V${sign * 0.6}H${r}z`;
  const pixel = (r * 2.06) / SHADES[0].length;
  const hero = `<g transform="translate(${cx} ${cy})"><g class="float">${dot(0, 0, r - 1, ` fill="${NIGHT}" fill-opacity=".72"`)}<g transform="rotate(7)">`
    + `<g class="up"><path fill="${PAC}" d="${half(0, 1)}"/><path fill="url(#shine)" d="${half(0, 1)}"/></g>`
    + `<g class="down"><path fill="${PAC}" d="${half(1, -1)}"/><path fill="url(#under)" d="${half(1, -1)}"/></g>`
    + `<g transform="translate(${num(-r * 1.1)} ${num(-r * 0.62)})"><g class="drop">${shades(pixel)}`
    + `<g transform="translate(${num(pixel * 3.2)} ${num(pixel * 0.8)})"><path class="glint" fill="#fff" d="M0-15Q1.4-1.4 15 0 1.4 1.4 0 15-1.4 1.4-15 0-1.4-1.4 0-15z"/></g></g></g></g></g></g>`;

  save(name, w, h, 'Experience', {
    ink,
    defs: `<radialGradient id="rim"><stop offset=".56" stop-color="#d6ebff" stop-opacity=".8"/><stop offset=".72" stop-color="#9fd0ff" stop-opacity=".28"/><stop offset="1" stop-color="#9fd0ff" stop-opacity="0"/></radialGradient>`
      + `<radialGradient id="shine" gradientUnits="userSpaceOnUse" cx="${num(-r * 0.25)}" cy="${num(-r * 0.75)}" r="${num(r * 0.75)}"><stop stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>`
      + `<linearGradient id="under" gradientUnits="userSpaceOnUse" x1="0" y1="${num(r * 0.1)}" x2="${num(r * 0.2)}" y2="${r}"><stop stop-color="#f08a00" stop-opacity="0"/><stop offset="1" stop-color="#e06a00" stop-opacity=".85"/></linearGradient>`,
    still: '.up{transform:rotate(9deg)}.down{transform:rotate(-9deg)}.bold{opacity:0}.shard{opacity:.7}',
    motion: [
      '.ring{animation:pulse 3.6s ease-in-out infinite}@keyframes pulse{0%,100%{opacity:.62}40%{opacity:1}}',
      ...aura.map(([k]) => `.r${k}{animation-delay:${num(k * 0.32 - 3.6)}s}`),
      `.shard{animation:lift 4s linear infinite}@keyframes lift{0%{transform:none;opacity:0}20%{opacity:.95}70%{opacity:.7}100%{transform:translateY(${-Math.round(r * 2.1)}px) rotate(140deg);opacity:0}}`,
      '.float{animation:float 5s ease-in-out infinite}@keyframes float{50%{transform:translateY(-5px)}}',
      '.up{animation:up 3s ease-in-out infinite}@keyframes up{0%,60%,100%{transform:rotate(9deg)}80%{transform:rotate(1deg)}}',
      '.down{animation:down 3s ease-in-out infinite}@keyframes down{0%,60%,100%{transform:rotate(-9deg)}80%{transform:rotate(-1deg)}}',
      // the shades drop in once
      `.drop{animation:drop 1.5s .9s cubic-bezier(.3,0,.4,1) backwards}@keyframes drop{0%{transform:translateY(${-Math.min(cy + 40, 145)}px);opacity:0}30%{opacity:1}}`,
      // every twelve seconds: ghosts arrive, the shades glint, ghosts turn blue and go
      '.crowd{animation:sneak 12s infinite}@keyframes sneak{0%,34%{transform:translateX(130px);animation-timing-function:cubic-bezier(.2,.6,.4,1)}48%,64%{transform:none;animation-timing-function:cubic-bezier(.6,0,.9,.6)}72%,100%{transform:translateX(130px)}}',
      '.glint{animation:glint 12s linear infinite}@keyframes glint{0%,19%{transform:scale(0) rotate(0deg)}22%{transform:scale(1) rotate(45deg)}26%,55%{transform:scale(0) rotate(90deg)}58%{transform:scale(1.25) rotate(135deg)}63%,100%{transform:scale(0) rotate(180deg)}}',
      '.bold{animation:bold 12s step-end infinite}@keyframes bold{0%{opacity:1}59%{opacity:0}}',
      '.blue{animation:blue 12s step-end infinite}@keyframes blue{0%{opacity:0}59%{opacity:1}}',
      '.shiver{animation:shiver .16s step-end infinite}@keyframes shiver{50%{transform:translateX(1px)}}',
      '.cursor{animation:cursor 1.1s step-end infinite}@keyframes cursor{50%{opacity:0}}',
    ].join(''),
    body: rounded(night[0][1] + aura.map(([k, d]) => `<g class="ring r${k}">${d}</g>`).join('')
      + `<circle cx="${cx}" cy="${cy}" r="${num(r * 1.75)}" fill="url(#rim)"/>`
      + `<ellipse cx="${cx}" cy="${num(cy + r * 1.36)}" rx="${num(r * 0.8)}" ry="${num(r * 0.11)}" fill="${NIGHT}" fill-opacity=".5"/>`
      + shards + `<g class="crowd">${crowd}</g>` + hero + jobs(ink, layout), w, h, 14),
  });
}

// ---------------------------------------------------------------- open source

// The same three widths again. `columns` puts the PR numbers beside the repo names, not below them.
const SHELVES = {
  'opensource': { w: 840, h: 205, big: 25, small: 16, left: 30, top: 46, row: 27, hero: [700, 100, 46], reach: 232, columns: true, note: 'under' },
  'opensource-tablet': { w: 540, h: 270, big: 22, small: 15, left: 24, top: 44, row: 25, hero: [449, 132, 40], reach: 196, columns: false, note: 'left' },
  'opensource-phone': { w: 410, h: 264, big: 21, small: 14, left: 22, top: 42, row: 24, hero: [326, 124, 38], reach: 172, columns: false, note: 'left' },
};
const LILAC = '#cdc5ff', IRIS = '#9d8df5';

function merged(ink, { h, big, small, left, top, row, hero: [cx], columns, note }) {
  const { call: name, note: words, repos } = profile.contributions;
  const beside = left + Math.max(...repos.map(({ repo }) => measure(repo, small))) + small * 1.2;
  let out = ink.write(call(name), left, top, big), y = top + row * (columns ? 1.2 : 1);
  for (const { repo, prs } of repos) {
    const numbers = [[prs.map((pr) => `#${pr}`).join(' '), MIST]];
    out += ink.write([[repo, AMBER]], left, y, small, 'regular')
      + (columns ? ink.write(numbers, beside, y, small, 'regular') : ink.write(numbers, left + small, y + small * 1.25, small, 'regular'));
    y += row * (columns ? 1 : 1.85);
  }
  const size = 13, x = { left, under: cx - measure(words, size) / 2 }[note];
  return out + ink.write([[words, HAZE]], x, h - 14, size, 'regular');
}

// A branch that finds its way back into main, over and over.
function opensource(name) {
  const layout = SHELVES[name], { w, h, hero: [cx, cy, r], reach } = layout;
  const ink = new Lettering(), row = 41, rings = 7;

  // The Experience night, with the light turned round to lilac.
  const night = mosaic(w, h, row, 11, (x, y, n) => [0, oklch(mix(0.19, 0.27, 0.25 + 0.5 * (x / w) + (n - 0.5) * 0.7), 0.055, 268)]);
  const aura = mosaic(w, h, row, 5, (x, y, n) => {
    const d = Math.max(0, Math.hypot(x - cx, y - cy) / reach + (n - 0.5) * 0.2);
    return d < 1 && [Math.floor(d * rings), oklch(mix(0.74, 0.235, d ** 0.72), mix(0.15, 0.05, d ** 1.3), mix(300, 272, d))];
  });

  // Main runs down the left. The side branch drops, then curves into it at the merge.
  const side = r * 0.36, end = r * 0.6, join = r * 0.08, bend = r * -0.3, line = num(r * 0.11);
  const nodes = [[-side, -end], [side, -end], [-side, join], [-side, end]].map(([x, y], i) =>
    dot(x, y, r * 0.15, ` class="node n${i}" fill="${NIGHT}" stroke="${LILAC}" stroke-width="${num(r * 0.08)}"`)).join('');
  const hero = `<g transform="translate(${cx} ${cy})"><g class="float">${dot(0, 0, r * 1.02, ` fill="${NIGHT}"`)}`
    + `<g fill="none" stroke-width="${line}"><path stroke="${IRIS}" d="M${num(-side)} ${num(-end)}V${num(end)}"/>`
    + `<path class="branch" pathLength="1" stroke="${LILAC}" d="M${num(side)} ${num(-end)}V${num(bend)}C${num(side)} ${num(join - r * 0.08)} ${num(side * 0.3)} ${num(join)} ${num(-side)} ${num(join)}"/></g>`
    + `${nodes}</g></g>`;

  save(name, w, h, 'Open Source', {
    ink,
    defs: `<radialGradient id="halo"><stop offset=".54" stop-color="#ece8ff" stop-opacity=".8"/><stop offset=".72" stop-color="${LILAC}" stop-opacity=".28"/><stop offset="1" stop-color="${LILAC}" stop-opacity="0"/></radialGradient>`,
    still: '.branch{stroke-dasharray:1;stroke-dashoffset:0}',
    motion: [
      '.ring{animation:pulse 3.6s ease-in-out infinite}@keyframes pulse{0%,100%{opacity:.62}40%{opacity:1}}',
      ...aura.map(([k]) => `.r${k}{animation-delay:${num(k * 0.32 - 3.6)}s}`),
      '.float{animation:float 5s ease-in-out infinite}@keyframes float{50%{transform:translateY(-5px)}}',
      // every six seconds: the branch draws itself in, the nodes light up in turn, then it all drains into main
      '.branch{animation:branch 6s ease-in-out infinite}@keyframes branch{0%{stroke-dashoffset:1}28%,90%{stroke-dashoffset:0}100%{stroke-dashoffset:-1}}',
      `.node{animation:node 6s ease-in-out infinite}@keyframes node{0%,28%{fill:${NIGHT}}34%,76%{fill:${LILAC}}82%,100%{fill:${NIGHT}}}`,
      ...[0, 1, 2, 3].map((i) => `.n${i}{animation-delay:${num(i * 0.3)}s}`),
    ].join(''),
    body: rounded(night[0][1] + aura.map(([k, d]) => `<g class="ring r${k}">${d}</g>`).join('')
      + dot(cx, cy, r * 1.8, ' fill="url(#halo)"') + hero + merged(ink, layout), w, h, 14),
  });
}

profile.links.forEach(link);
Object.keys(LAYOUTS).forEach(experience);
Object.keys(SHELVES).forEach(opensource);
for (const [name, bytes] of written) console.log(`assets/${name}.svg`.padEnd(30) + `${(bytes / 1024).toFixed(1)} KB`.padStart(8));
