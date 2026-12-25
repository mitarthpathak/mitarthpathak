#!/usr/bin/env node
// Draws every picture between the banner and the Pac-Man graph.
//
//   edit art/profile.json, then:  node art/build.mjs
//
// A new project also needs its 3D object twice, with a transparent background:
// art/objects/<id>.webp (400 px) and art/objects/small/<id>.webp (112 px).
//
// No dependencies. Lettering is stored as outlines (glyphs.json) and the 3D objects are
// embedded, so the SVGs look the same on every device and call no outside service.

import { readFileSync, writeFileSync } from 'node:fs';

const art = new URL('./', import.meta.url);
const load = (path) => readFileSync(new URL(path, art));
const profile = JSON.parse(load('profile.json'));
const type = JSON.parse(load('glyphs.json'));

// ---------------------------------------------------------------- colour

// The banner's own syntax colours.
const MINT = '#a8edb0', AMBER = '#fbd25f', PAPER = '#ffffff', INK = '#050a24';

// Mosaic palettes in OKLCH: the banner's blue, and the navy of the hoodie.
const BLUE = { hue: 258, chroma: 0.185, lo: 0.35, hi: 0.475 };
const NAVY = { hue: 268, chroma: 0.055, lo: 0.2, hi: 0.3 };

// Only pictures without their own background need two versions. The light one uses
// mid-tones on purpose: some GitHub apps load it even when the page is dark.
const THEMES = {
  dark: { verb: MINT, string: AMBER, mark: '#f0f6fc', pellet: AMBER, pac: '#ffe600' },
  light: { verb: '#1f883d', string: '#ae630a', mark: '#6e7781', pellet: '#c08a1e', pac: '#f2c100' },
};
const ON_ART = { verb: MINT, string: AMBER, mark: PAPER };
const GHOSTS = ['#f0312b', '#ff94e0', '#19d8ea', '#ff9a2e'];
const SCARED = '#2b3bea';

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

// ---------------------------------------------------------------- lettering

const num = (n) => String(Math.round(n * 100) / 100);
const percent = (part, whole) => num((part / whole) * 100) + '%';

// The banner says everything as  Verb ("string")  and so does the rest of the page.
const call = ([verb, string], t = ON_ART) =>
  [[verb, t.verb], [' (', t.mark], ['"', t.string], [string, t.string], ['"', t.string], [')', t.mark]];

// Each file carries only the letters it uses. Positions are in 1/1000 em until placed.
class Lettering {
  #used = new Map();

  #ref(ch, weight) {
    const d = type[weight][ch];
    if (!d) throw new Error(`art/glyphs.json has no outline for "${ch}"`);
    const key = weight + ch;
    if (!this.#used.has(key)) this.#used.set(key, { id: 'g' + this.#used.size.toString(36), d });
    return this.#used.get(key).id;
  }

  layout(runs, weight = 'bold') {
    const glyphs = [];
    let x = 0;
    for (const [string, fill] of runs) {
      const word = type.words[string]; // Indian scripts are stored as whole, shaped words
      if (word) {
        glyphs.push({ key: string, d: word.d, x, fill });
        x += word.w;
      } else {
        for (const ch of string) {
          if (ch !== ' ') glyphs.push({ key: ch, ref: this.#ref(ch, weight), x, fill });
          x += type.advance;
        }
      }
    }
    return { glyphs, width: x };
  }

  static draw({ d, ref, x, fill }, attrs = '') {
    return d
      ? `<path d="${d}" transform="translate(${Math.round(x)})" fill="${fill}"${attrs}/>`
      : `<use href="#${ref}" x="${Math.round(x)}" fill="${fill}"${attrs}/>`;
  }

  static place(x, y, size, inner) {
    return `<g transform="translate(${num(x)} ${num(y)}) scale(${size / 1000})">${inner}</g>`;
  }

  write(runs, x, y, size, weight) {
    return Lettering.place(x, y, size, this.layout(runs, weight).glyphs.map((g) => Lettering.draw(g)).join(''));
  }

  get defs() {
    return [...this.#used.values()].map(({ id, d }) => `<path id="${id}" d="${d}"/>`).join('');
  }
}

const measure = (runs, size) => (new Lettering().layout(runs).width * size) / 1000;

// ---------------------------------------------------------------- shapes

function random(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The banner's triangles, at the size they show up on a profile page.
function mosaic(w, h, { hue, chroma, lo, hi }, seed) {
  const side = 52, row = 45, steps = 9, rand = random(seed);
  const shades = Array(steps).fill('');
  for (let j = 0; j * row < h; j++) {
    for (let i = -2; (i * side) / 2 < w; i++) {
      const x = (i * side) / 2, y = j * row;
      const light = 0.1 + (0.5 * (x + side / 2)) / w + (0.12 * (y + row / 2)) / h + (rand() - 0.5) * 0.62;
      shades[Math.floor(Math.min(0.999, Math.max(0, light)) * steps)] += (i + j) % 2 === 0
        ? `M${x} ${y + row}l${side / 2}-${row} ${side / 2} ${row}z`
        : `M${x} ${y}h${side}l-${side / 2} ${row}z`;
    }
  }
  return shades.map((d, k) => {
    const c = oklch(lo + ((hi - lo) * k) / (steps - 1), chroma, hue);
    return d && `<path fill="${c}" stroke="${c}" stroke-width=".7" d="${d}"/>`;
  }).join('');
}

const panel = (x, y, w, h, r) =>
  `<rect x="${num(x)}" y="${num(y)}" width="${num(w)}" height="${num(h)}" rx="${r}" fill="${INK}" fill-opacity=".36" stroke="#fff" stroke-opacity=".12"/>`;

const picture = (file, x, y, size) =>
  `<image href="data:image/webp;base64,${load(`objects/${file}.webp`).toString('base64')}" x="${num(x)}" y="${num(y)}" width="${size}" height="${size}"/>`;

const dot = (x, y, r, attrs = '') => `<circle cx="${num(x)}" cy="${num(y)}" r="${r}"${attrs}/>`;

// Two half discs that swing apart, like the arcade sprite. Faces right.
const pacman = (r, fill) =>
  `<g fill="${fill}"><path class="jaw-up" d="M${-r} 0A${r} ${r} 0 0 1 ${r} 0V.6H${-r}z"/><path class="jaw-down" d="M${-r} 0A${r} ${r} 0 0 0 ${r} 0V-.6H${-r}z"/></g>`;
const jaw = (name, sign) =>
  `.${name}{animation:${name} .36s step-end infinite}@keyframes ${name}{` +
  [2, 22, 42, 22].map((deg, i) => `${i * 25}%{transform:rotate(${sign * deg}deg)}`).join('') + '}';
const JAWS_OPEN = '.jaw-up{transform:rotate(-30deg)}.jaw-down{transform:rotate(30deg)}';
const CHOMP = jaw('jaw-up', -1) + jaw('jaw-down', 1);

function ghost(r, fill, scared) {
  const wave = Array.from({ length: 6 }, (_, i) => `l${num(-r / 3)} ${num((i % 2 ? 0.3 : -0.3) * r)}`).join('');
  const body = `<path fill="${fill}" d="M${-r} 0A${r} ${r} 0 0 1 ${r} 0V${r}${wave}z"/>`;
  if (scared) {
    const zigzag = [-1, 1, -1, 1, -1].map((s) => `l${num(r * 0.24)} ${num(s * r * 0.2)}`).join('');
    return body + `<g fill="#ffd9c2">${dot(-r * 0.36, -r * 0.2, num(r * 0.15))}${dot(r * 0.36, -r * 0.2, num(r * 0.15))}</g>`
      + `<path fill="none" stroke="#ffd9c2" stroke-width="${num(r * 0.13)}" stroke-linejoin="round" d="M${num(-r * 0.6)} ${num(r * 0.42)}${zigzag}"/>`;
  }
  return body + [-0.32, 0.48].map((x) =>
    `<ellipse cx="${num(x * r)}" cy="${num(-0.15 * r)}" rx="${num(0.27 * r)}" ry="${num(0.34 * r)}" fill="#fff"/>` +
    dot((x + 0.12) * r, -0.1 * r, num(0.15 * r), ' fill="#1b2fd6"')).join('');
}

// ---------------------------------------------------------------- files

const written = [];

// `still` always applies. `motion` is dropped for people who ask their system for less of it.
function save(name, w, h, title, { ink, defs = '', still = '', motion = '', body }) {
  const css = still + (motion && `@media (prefers-reduced-motion:no-preference){${motion}}`);
  const all = (ink?.defs ?? '') + defs;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img">`
    + `<title>${title.replace(/&/g, '&amp;')}</title>${css && `<style>${css}</style>`}${all && `<defs>${all}</defs>`}${body}</svg>\n`;
  writeFileSync(new URL(`../assets/${name}.svg`, art), svg);
  written.push([name, svg.length]);
}

const rounded = (inner, w, h, r = 14, inset = 0) =>
  `<clipPath id="card"><rect x="${inset}" y="${inset}" width="${w - 2 * inset}" height="${h - 2 * inset}" rx="${r}"/></clipPath><g clip-path="url(#card)">${inner}</g>`;

// ---------------------------------------------------------------- the pictures

function link({ id, label, primary }) {
  const w = 148, h = 44, size = 16, arrow = 9, gap = 9, ink = new Lettering();
  const text = measure([[label, '']], size), x = (w - text - gap - arrow) / 2;
  const colour = primary ? '#1d1a05' : PAPER;
  const fill = primary ? `<rect width="${w}" height="${h}" fill="${AMBER}"/>` : mosaic(w, h, BLUE, label.length * 13);
  const body = rounded(fill, w, h, 19, 3) + ink.write([[label, colour]], x, h / 2 + 5, size)
    + `<path d="M${num(x + text + gap)} ${h / 2 + 4.5}l${arrow}-${arrow}m-${arrow - 2} 0h${arrow - 2}v${arrow - 2}" fill="none" stroke="${primary ? colour : AMBER}" stroke-width="2"/>`;
  save(`link-${id}`, w, h, label, { ink, body });
}

// Pac-Man eats "Theorize later", leaves "Ship first" alone, and the theory comes back later.
function motto(theme) {
  const t = THEMES[theme], w = 840, h = 72, size = 40, r = 21, loop = 13;
  const arrives = 3, turns = 5.9, leaves = 6.2, gone = 8, returns = 9.2; // seconds
  const ink = new Lettering(), [ship, theorize] = profile.motto;
  const { glyphs, width } = ink.layout([...call(ship, t), ['  ', t.mark], ...call(theorize, t)]);
  const cell = (type.advance * size) / 1000, left = (w - (width * size) / 1000) / 2;
  const safe = ship.join('').length + 5; // cells taken by the first call
  const outside = w + r + 6, bite = left + (safe + 1) * cell;

  let motion = '', letters = '';
  glyphs.forEach((g, i) => {
    const n = Math.round(g.x / type.advance);
    if (n < safe) return void (letters += Lettering.draw(g));
    const reached = (outside - (left + (n + 0.5) * cell)) / (outside - bite);
    const eaten = arrives + reached * (turns - 0.3 - arrives), back = returns + (n - safe - 2) * 0.07;
    motion += `.l${i}{animation:l${i} ${loop}s step-end infinite}@keyframes l${i}{0%{opacity:1}${percent(eaten, loop)}{opacity:0}${percent(back, loop)}{opacity:1}}`;
    letters += Lettering.draw(g, ` class="l${i}"`);
  });
  motion += `.run{animation:run ${loop}s linear infinite}@keyframes run{0%,${percent(arrives, loop)}{transform:translateX(${outside}px)}`
    + `${percent(turns - 0.3, loop)},${percent(leaves, loop)}{transform:translateX(${num(bite)}px)}${percent(gone, loop)},100%{transform:translateX(${outside}px)}}`
    + `.turn{animation:turn ${loop}s step-end infinite}@keyframes turn{0%{transform:scaleX(-1)}${percent(turns, loop)}{transform:scaleX(1)}}` + CHOMP;
  save(`motto-${theme}`, w, h, 'Ship first, theorize later', {
    ink,
    still: `${JAWS_OPEN}.run{transform:translateX(${outside}px)}`,
    motion,
    body: Lettering.place(left, h / 2 + 11, size, letters)
      + `<g transform="translate(0 ${h / 2})"><g class="run"><g class="turn">${pacman(r, t.pac)}</g></g></g>`,
  });
}

// The dividers tell a small story on the way down to the Pac-Man graph: more ghosts join the
// chase each time, until the last one, where the power pellet is eaten and they run from him.
function trail(name, theme, ghosts, scared = false) {
  const t = THEMES[theme], w = 840, h = 40, r = 13, gap = 30, first = 58, each = 36, loop = 14, moving = 9;
  const tail = first + (ghosts - 1) * each + r + 6;
  // Everyone is drawn relative to Pac-Man, always to his left.
  const [from, to, rest] = scared ? [w + tail, -r - 6, w * 0.7] : [-r - 6, w + tail, w * 0.24];
  let motion = '', pellets = '';
  for (let i = 0; i < w / gap; i++) {
    const x = gap / 2 + i * gap, power = !scared && i === w / gap - 1;
    const eaten = scared ? x > rest - r : x < rest + r;
    const at = percent(((x - from) / (to - from)) * moving, loop);
    motion += `.p${i}{animation:p${i} ${loop}s infinite}@keyframes p${i}{0%{opacity:1;animation-timing-function:step-end}`
      + `${at},${percent(moving + 2, loop)}{opacity:0}${percent(moving + 3, loop)},100%{opacity:1}}`;
    pellets += dot(x, h / 2, power ? 7 : 2.6, ` class="p${i}"${eaten ? ' opacity="0"' : ''}`);
  }
  const chase = Array.from({ length: ghosts }, (_, i) =>
    `<g transform="translate(${-(first + i * each)})"><g class="hop${i % 2}">${ghost(r, scared ? SCARED : GHOSTS[i], scared)}</g></g>`).join('');
  motion += `.run{animation:run ${loop}s linear infinite}@keyframes run{0%{transform:translateX(${from}px)}${percent(moving, loop)},100%{transform:translateX(${to}px)}}`
    + `.hop0,.hop1{animation:hop .5s step-end infinite}.hop1{animation-delay:-.25s}@keyframes hop{0%{transform:none}50%{transform:translateY(-1.5px)}}` + CHOMP;
  save(`${name}-${theme}`, w, h, 'Pac-Man divider', {
    still: `${JAWS_OPEN}.run{transform:translateX(${num(rest)}px)}`,
    motion,
    body: `<g fill="${t.pellet}">${pellets}</g><g transform="translate(0 ${h / 2})"><g class="run">${chase}`
      + `<g${scared ? ' transform="scale(-1 1)"' : ''}>${pacman(r, t.pac)}</g></g></g>`,
  });
}

function project({ id, name, hue, chroma, first, then }, seed) {
  const w = 400, h = 200, gutter = 12, size = 15.6, x = 29, object = 152, ink = new Lettering();
  const each = then.length > 6 ? 1.6 : 2.6, loop = num(then.length * each);
  const lines = then.map((c) => ink.layout(call(c)));
  const wide = Math.max(measure(call(first), size), ...lines.map((l) => (l.width * size) / 1000));

  // The part every version of the second line shares stays put. The rest flips over, letter by letter.
  const same = (i) => lines.every(({ glyphs: g }) => g[i] && g[i].key === lines[0].glyphs[i].key && g[i].x === lines[0].glyphs[i].x);
  let shared = 0;
  while (same(shared)) shared++;
  const second = lines[0].glyphs.slice(0, shared).map((g) => Lettering.draw(g)).join('')
    + lines.map(({ glyphs }, v) => `<g class="${v ? 'v off' : 'v'}">` + glyphs.slice(shared).map((g, i) =>
      Lettering.draw(g, ` style="animation-delay:${num(v * each + (shared + i) * 0.04)}s"`)).join('') + '</g>').join('');

  const scene = mosaic(w, h, { hue, chroma, lo: 0.33, hi: 0.52 }, seed * 7 + 3)
    + `<ellipse cx="${w - 12 - object / 2}" cy="${h - 20}" rx="${object / 2}" ry="13" fill="url(#shade)"/>`
    + panel(14, 63, wide + 30, 74, 18)
    + ink.write(call(first), x, 93.5, size) + Lettering.place(x, 119.5, size, second)
    + `<g class="bob">${picture(id, w - 12 - object, 22, object)}</g>`;
  save(`project-${id}`, w, h + gutter, name, { // the gutter keeps the title off the picture on phones
    ink,
    defs: `<radialGradient id="shade"><stop stop-color="${INK}" stop-opacity=".55"/><stop offset="1" stop-color="${INK}" stop-opacity="0"/></radialGradient>`,
    still: '.off *{opacity:0}',
    motion: `.v *{animation:flip ${loop}s step-end infinite}@keyframes flip{0%{opacity:1}${percent(1, then.length)},100%{opacity:0}}`
      + `.bob{animation:bob 6s ease-in-out ${num(-0.9 * seed)}s infinite}@keyframes bob{50%{transform:translateY(-6px)}}`,
    body: rounded(scene, w, h),
  });
}

function journey(phone) {
  const stops = profile.journey, now = stops.findIndex((s) => s.now), ink = new Lettering();
  const [w, h, step, start, across] = phone ? [410, 470, 110, 54, 46] : [840, 196, 202, 46, 50];
  const at = (d) => (phone ? [across, start + d] : [start + d, across]);
  const end = phone ? step * (stops.length - 1) : w - 2 * start;
  const track = phone ? panel(across - 23, start - 30, 46, end + 60, 23) : panel(start - 26, across - 23, w - 2 * start + 52, 46, 23);

  let pellets = '', labels = '';
  for (let i = 0; (i * step) / 8 <= end; i++) {
    const stop = i / 8, [x, y] = at(stop * step);
    if (Math.abs(stop - now) < 0.13) continue; // that is where Pac-Man is
    pellets += Number.isInteger(stop)
      ? dot(x, y, 8, stop > now ? ' class="blink"' : '')
      : dot(x, y, 2.6, stop < now ? ' opacity=".3"' : '');
  }
  stops.forEach((s, i) => {
    const [x, y] = at(i * step), [lx, ly] = phone ? [88, y - 4] : [x - 12, 112];
    labels += ink.write(call(s.call), lx, ly, phone ? 19 : 15.2);
    s.lines.forEach((line, j) => { labels += ink.write([[line, PAPER]], lx, ly + 24 + j * 21, phone ? 15.5 : 13.4, 'regular'); });
  });
  const [x, y] = at(now * step);
  save(phone ? 'journey-phone' : 'journey', w, h, 'Learn, analyse, build, next', {
    ink,
    still: JAWS_OPEN,
    motion: CHOMP + '.blink{animation:blink .9s step-end infinite}@keyframes blink{0%{opacity:1}50%{opacity:.2}}',
    body: rounded(mosaic(w, h, BLUE, 5) + track + `<g fill="${AMBER}">${pellets}</g>`
      + `<g transform="translate(${num(x)} ${num(y)})${phone ? ' rotate(90)' : ''}">${pacman(15, '#ffe600')}</g>` + labels, w, h),
  });
}

// One dot for every tool a project really runs on, in that project's colour.
function stack(phone) {
  const { projects, stack: { front, back } } = profile, ink = new Lettering();
  const blocks = phone ? [[...front, ...back]] : [front, back];
  const w = phone ? 410 : 840, row = 37, head = 92, gap = phone ? 39 : 41;
  const h = head + Math.max(...blocks.map((b) => b.length)) * row + 6;
  let body = '';
  blocks.forEach((tools, b) => {
    const left = 16 + b * 412, column = (c) => left + 166 + c * gap;
    projects.forEach((p, c) => { body += `<use href="#${p.id}" x="${column(c)}" y="42"/>`; });
    tools.forEach((tool, r) => {
      const y = head + r * row;
      body += ink.write([[tool.name, PAPER]], left + 2, y + 5, 16);
      projects.forEach((p, c) => {
        body += tool.in.includes(p.id)
          ? dot(column(c), y, 8.5, ` fill="${oklch(0.8, 0.125, p.hue)}"`)
          : dot(column(c), y, 2.2, ' fill="#fff" fill-opacity=".28"');
      });
    });
  });
  save(phone ? 'stack-phone' : 'stack', w, h, 'Which tools each project uses', {
    ink,
    defs: projects.map((p) => `<g id="${p.id}">${picture(`small/${p.id}`, -18, -18, 36)}</g>`).join(''),
    body: rounded(mosaic(w, h, NAVY, 11) + body, w, h),
  });
}

// ---------------------------------------------------------------- draw

profile.links.forEach(link);
for (const theme of ['dark', 'light']) {
  motto(theme);
  trail('trail-1', theme, 1);
  trail('trail-2', theme, 2);
  trail('trail-3', theme, 4);
  trail('trail-4', theme, 4, true);
}
profile.projects.forEach(project);
for (const phone of [false, true]) {
  journey(phone);
  stack(phone);
}

for (const [name, bytes] of written) console.log(`assets/${name}.svg`.padEnd(36) + `${(bytes / 1024).toFixed(1)} KB`.padStart(8));
