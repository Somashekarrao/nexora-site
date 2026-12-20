// Generates Pinterest pin images + a bulk-upload CSV from your roundup pages.
// Run:  npm run pins
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import satori from 'satori';
import { Resvg } from '@resvg/resvg-js';

// ---------- settings you may change ----------
const SITE = 'https://nexora-site-theta.vercel.app'; // your live address, no trailing slash
const DEFAULT_BOARD = 'Tech Gadgets';                 // must match a board name on Pinterest exactly
const PINS_PER_DAY = 1;                               // 1-2 is safe
const POST_HOUR = 15;                                 // UTC hour. Pinterest reads CSV times as UTC. 15 UTC = 8:30 PM India time
// ---------------------------------------------

// Options:  npm run pins -- --only-photo --start=2026-12-13
//   --only-photo   skip the text pins (use after they're already uploaded)
//   --start=DATE   first publish day (YYYY-MM-DD). Default: tomorrow.
const ARGS = process.argv.slice(2);
const ONLY_PHOTO = ARGS.includes('--only-photo');
const READY_ONLY = ARGS.includes('--ready-only'); // only add images from pins/ready (skip text and photo pins)
const START = (ARGS.find((a) => a.startsWith('--start=')) || '').split('=')[1];
//   --only=NAME    only handle roundup files whose name contains NAME (e.g. --only=coding-setup)
const ONLY = (ARGS.find((a) => a.startsWith('--only=')) || '').split('=')[1];

const ROOT = process.cwd();
const ROUNDUPS = path.join(ROOT, 'src/pages/roundups');
const OUT_IMG = path.join(ROOT, 'public/pins');
const OUT_CSV = path.join(ROOT, 'pins/pins.csv');
const copy = JSON.parse(fs.readFileSync(path.join(ROOT, 'pins/copy.json'), 'utf8'));

const font = (pkg, file) =>
  fs.readFileSync(path.join(ROOT, 'node_modules/@fontsource', pkg, 'files', file));
const fonts = [
  { name: 'Head', data: font('bricolage-grotesque', 'bricolage-grotesque-latin-800-normal.woff'), weight: 800 },
  { name: 'Body', data: font('instrument-sans', 'instrument-sans-latin-600-normal.woff'), weight: 600 },
  // fallback with the rupee sign (U+20B9), used when the main fonts lack a glyph
  { name: 'Rupee', data: font('noto-sans', 'noto-sans-latin-ext-700-normal.woff'), weight: 700 },
];

const INK = '#14202B', LAMP = '#F2B33D', MIST = '#EEF1F4', SLATE = '#9FB0BF';
const h = (type, style, children) => ({ type, props: { style: { display: 'flex', ...style }, children } });

function card({ headline, sub, price, kind }) {
  const long = headline.length > 34;
  return h('div', {
    width: 1000, height: 1500, boxSizing: 'border-box', flexDirection: 'column', justifyContent: 'space-between',
    padding: 90, background: INK, fontFamily: 'Body, Rupee', color: MIST,
    backgroundImage: 'radial-gradient(circle at 85% 12%, rgba(242,179,61,0.55), rgba(242,179,61,0) 55%)',
  }, [
    h('div', { fontFamily: 'Head, Rupee', fontSize: 44, letterSpacing: 8, color: LAMP }, 'NEXORA'),
    h('div', { flexDirection: 'column' }, [
      h('div', { fontSize: 34, color: LAMP, marginBottom: 28, letterSpacing: 4 },
        kind === 'roundup' ? 'THE LIST' : 'DESK PICK'),
      h('div', { fontFamily: 'Head, Rupee', fontSize: long ? 104 : 124, lineHeight: 1.02, letterSpacing: -3, color: '#fff' }, headline),
      h('div', { fontSize: 44, color: SLATE, marginTop: 36, lineHeight: 1.3 }, sub),
      price ? h('div', {
        marginTop: 56, alignSelf: 'flex-start', background: LAMP, color: INK,
        fontFamily: 'Head, Rupee', fontSize: 72, padding: '14px 40px', borderRadius: 14,
      }, price) : h('div', {}, ''),
    ]),
    h('div', { justifyContent: 'space-between', alignItems: 'center', fontSize: 34, color: SLATE,
      borderTop: '2px solid #2B3B4A', paddingTop: 36 }, [
      h('div', {}, 'Full list on the site'),
      h('div', { color: LAMP }, 'Tap to see all'),
    ]),
  ]);
}


// ---------- photo style: your picture + headline + the list ----------
const BG_DIR = path.join(ROOT, 'pins/backgrounds');
function findBg(...names) {
  for (const n of names) for (const ext of ['jpg', 'jpeg', 'png']) {
    const f = path.join(BG_DIR, `${n}.${ext}`);
    if (fs.existsSync(f)) {
      const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
      return `data:${mime};base64,${fs.readFileSync(f).toString('base64')}`;
    }
  }
  return null;
}

function photoCard({ bg, headline, items = [], price, name }) {
  const top = h('div', {
    position: 'absolute', top: 0, left: 0, width: 1000, height: 640, boxSizing: 'border-box',
    padding: '80px 80px 0', flexDirection: 'column',
    backgroundImage: 'linear-gradient(to bottom, rgba(20,32,43,0.94), rgba(20,32,43,0.55) 60%, rgba(20,32,43,0))',
  }, [
    h('div', { fontFamily: 'Head, Rupee', fontSize: 40, letterSpacing: 8, color: LAMP }, 'NEXORA'),
    h('div', { fontFamily: 'Head, Rupee', fontSize: headline.length > 30 ? 92 : 108, lineHeight: 1.02,
      letterSpacing: -3, color: '#fff', marginTop: 30 }, headline),
  ]);

  const rows = items.map((it, i) => h('div', {
    alignItems: 'center', justifyContent: 'space-between', padding: '16px 0',
    borderTop: i ? '2px solid #2B3B4A' : '0px solid transparent',
  }, [
    h('div', { alignItems: 'center' }, [
      h('div', { width: 54, height: 54, borderRadius: 27, background: LAMP, color: INK, fontFamily: 'Head, Rupee',
        fontSize: 32, alignItems: 'center', justifyContent: 'center', marginRight: 26 }, String(i + 1)),
      h('div', { fontSize: 40, color: '#fff' }, it.short),
    ]),
    h('div', { fontFamily: 'Head, Rupee', fontSize: 40, color: LAMP }, it.price),
  ]));

  const single = name ? [
    h('div', { fontFamily: 'Head, Rupee', fontSize: 64, color: '#fff', lineHeight: 1.05 }, name),
    price ? h('div', { marginTop: 28, alignSelf: 'flex-start', background: LAMP, color: INK, fontFamily: 'Head, Rupee',
      fontSize: 60, padding: '10px 34px', borderRadius: 14 }, price) : h('div', {}, ''),
  ] : [];

  const bottom = h('div', {
    position: 'absolute', bottom: 0, left: 0, width: 1000, boxSizing: 'border-box', padding: '50px 80px 60px',
    flexDirection: 'column', background: 'rgba(20,32,43,0.94)',
  }, [
    ...(items.length ? rows : single),
    h('div', { marginTop: 30, fontSize: 32, color: SLATE }, 'Full list and links on the site'),
  ]);

  return h('div', {
    position: 'relative', width: 1000, height: 1500, fontFamily: 'Body, Rupee', color: MIST,
    backgroundImage: `url(${bg})`, backgroundSize: '1000px 1500px', backgroundPosition: 'center',
    backgroundColor: INK,
  }, [top, bottom]);
}

async function renderPhoto(spec, file) {
  const svg = await satori(photoCard(spec), { width: 1000, height: 1500, fonts });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1000 } }).render().asPng();
  fs.writeFileSync(path.join(OUT_IMG, file), png);
}

async function render(spec, file) {
  const svg = await satori(card(spec), { width: 1000, height: 1500, fonts });
  const png = new Resvg(svg, { fitTo: { mode: 'width', value: 1000 } }).render().asPng();
  fs.writeFileSync(path.join(OUT_IMG, file), png);
}

const csvCell = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
const pad = (n) => String(n).padStart(2, '0');
const stamp = (d) => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:00:00`;

fs.mkdirSync(OUT_IMG, { recursive: true });
fs.mkdirSync(path.dirname(OUT_CSV), { recursive: true });

const rows = [];
let slot = 0;
const day0 = START ? new Date(`${START}T00:00:00Z`) : new Date();
if (!START) day0.setUTCDate(day0.getUTCDate() + 1);
day0.setUTCHours(POST_HOUR, 0, 0, 0);
const when = () => {
  const d = new Date(day0);
  d.setUTCDate(d.getUTCDate() + Math.floor(slot / PINS_PER_DAY));
  d.setUTCHours(POST_HOUR + (slot % PINS_PER_DAY) * 3);
  slot++; return stamp(d);
};

for (const f of fs.readdirSync(ROUNDUPS).filter((x) => x.endsWith('.md') && (!ONLY || x.includes(ONLY)))) {
  const slug = f.replace(/\.md$/, '');
  const { data } = matter(fs.readFileSync(path.join(ROUNDUPS, f), 'utf8'));
  const key = Object.keys(copy).find((k) => slug.includes(k));
  const c = key ? copy[key] : {};
  const link = `${SITE}/roundups/${slug}`;
  const board = c.board || DEFAULT_BOARD;
  const products = data.products || [];

  const pins = [
    { id: `${slug}-roundup`, kind: 'roundup',
      headline: c.roundup?.headline || data.title, sub: c.roundup?.sub || data.description,
      title: c.roundup?.title || data.title, description: c.roundup?.description || data.description },
    ...products.map((p, i) => ({
      id: `${slug}-${i + 1}`, kind: 'product', price: p.price,
      headline: c.products?.[i]?.headline || p.name.replace(/\s*\(.*?\)/g, ''),
      sub: c.products?.[i]?.sub || '',
      title: c.products?.[i]?.title || p.name,
      description: c.products?.[i]?.description || `${p.take} See the full list.`,
    })),
  ];

  for (const p of ONLY_PHOTO || READY_ONLY ? [] : pins) {
    const file = `${p.id}.png`;
    await render(p, file);
    rows.push([p.title, `${SITE}/pins/${file}`, board, '', p.description, link, when(), '']);
    console.log('made', file);
  }

  // Photo-style pins: only made when you put a picture in pins/backgrounds/
  // Name it <roundup-file-name>.jpg (used for the list pin), or <roundup-file-name>-1.jpg, -2.jpg... per product.
  const items = products.map((p, i) => ({
    short: c.products?.[i]?.short || p.name.replace(/\s*\(.*?\)/g, '').slice(0, 32),
    price: p.price,
  }));
  const photoPins = [
    { id: `${slug}-roundup`, bg: findBg(`${slug}`, `${slug}-roundup`), headline: c.roundup?.headline || data.title, items,
      title: c.roundup?.title || data.title, description: c.roundup?.description || data.description },
    ...products.map((p, i) => ({
      id: `${slug}-${i + 1}`, bg: findBg(`${slug}-${i + 1}`), headline: c.products?.[i]?.headline || p.name,
      name: items[i].short, price: p.price,
      title: c.products?.[i]?.title || p.name,
      description: c.products?.[i]?.description || `${p.take} See the full list.`,
    })),
  ];
  for (const p of READY_ONLY ? [] : photoPins) {
    if (!p.bg) continue;
    const file = `${p.id}-photo.png`;
    await renderPhoto(p, file);
    rows.push([p.title, `${SITE}/pins/${file}`, board, '', p.description, link, when(), '']);
    console.log('made', file);
  }

  // Ready-made images (for example an infographic you made in an AI image tool):
  // put them in pins/ready/ and start the file name with the roundup file name.
  // After a successful upload, move them to pins/done/ so they are not added again.
  // Files in done/ still count for numbering, so every image gets its own title.
  const READY = path.join(ROOT, 'pins/ready');
  const DONE = path.join(ROOT, 'pins/done');
  const list = (dir) => (fs.existsSync(dir)
    ? fs.readdirSync(dir).filter((x) => x.startsWith(slug) && /\.(png|jpe?g)$/i.test(x)).map((x) => ({ name: x, dir }))
    : []);
  const all = [...list(READY), ...list(DONE)].sort((a, b) => a.name.localeCompare(b.name));
  all.forEach((f, idx) => {
    if (f.dir !== READY) return;
    fs.copyFileSync(path.join(READY, f.name), path.join(OUT_IMG, f.name));
    // Pinterest rejects two pins with the same title in one upload, so the 2nd, 3rd... image
    // use titles/descriptions from "variants" in copy.json (or get a number added).
    const v = idx === 0 ? {} : c.roundup?.variants?.[idx - 1] || {};
    const baseTitle = c.roundup?.title || data.title;
    const title = v.title || (idx === 0 ? baseTitle : `${baseTitle} (${idx + 1})`);
    const desc = v.description || c.roundup?.description || data.description;
    rows.push([title, `${SITE}/pins/${f.name}`, board, '', desc, link, when(), '']);
    console.log('added', f.name);
  });
}

const header = ['Title', 'Media URL', 'Pinterest board', 'Thumbnail', 'Description', 'Link', 'Publish date', 'Keywords'];
fs.writeFileSync(OUT_CSV, [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n'), 'utf8');
console.log(`\nDone. ${rows.length} pins.\nImages: public/pins/\nCSV: pins/pins.csv`);