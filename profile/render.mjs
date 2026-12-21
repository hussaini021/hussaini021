import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import sharp from 'sharp';
import * as si from 'simple-icons';

const config = JSON.parse(await fs.readFile('profile/config.json', 'utf8'));
const OUT_DIR = 'profile/cards';
await fs.mkdir(OUT_DIR, { recursive: true });

let data = null;
let isSample = false;
try {
  data = JSON.parse(await fs.readFile('profile/data/github.json', 'utf8'));
} catch {
  isSample = true;
  data = {
    stats: { commits: 142, prs: 18, issues: 12, stars: 24, repos: 16, followers: 19 },
    languages: [
      { name: 'Python', pct: 44 },
      { name: 'Java', pct: 28 },
      { name: 'C#', pct: 16 },
      { name: 'JavaScript', pct: 12 }
    ],
    streak: { total: 215, current: 5, longest: 21, longestStart: '2026-08-02', longestEnd: '2026-08-22' },
    calendar: Array.from({ length: 364 }, (_, i) => ({
      date: `day-${i}`,
      contributionCount: (i * 7 + 3) % 9 === 0 ? 4 : (i * 3) % 5 === 0 ? 2 : (i % 4 === 0 ? 1 : 0)
    }))
  };
}

const FONT = `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`;

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const shortHash = s => crypto.createHash('sha1').update(s).digest('hex').slice(0, 7);

// 5x7 Pixel font for header name
const PIXEL_FONT = {
  A: ['01110','10001','10001','11111','10001','10001','10001'],
  B: ['11110','10001','10001','11110','10001','10001','11110'],
  C: ['01111','10000','10000','10000','10000','10000','01111'],
  D: ['11110','10001','10001','10001','10001','10001','11110'],
  E: ['11111','10000','10000','11110','10000','10000','11111'],
  F: ['11111','10000','10000','11110','10000','10000','10000'],
  G: ['01111','10000','10000','10111','10001','10001','01111'],
  H: ['10001','10001','10001','11111','10001','10001','10001'],
  I: ['11111','00100','00100','00100','00100','00100','11111'],
  J: ['00111','00010','00010','00010','10010','10010','01100'],
  K: ['10001','10010','10100','11000','10100','10010','10001'],
  L: ['10000','10000','10000','10000','10000','10000','11111'],
  M: ['10001','11011','10101','10101','10001','10001','10001'],
  N: ['10001','11001','10101','10011','10001','10001','10001'],
  O: ['01110','10001','10001','10001','10001','10001','01110'],
  P: ['11110','10001','10001','11110','10000','10000','10000'],
  Q: ['01110','10001','10001','10001','10101','10010','01101'],
  R: ['11110','10001','10001','11110','10100','10010','10001'],
  S: ['01111','10000','10000','01110','00001','00001','11110'],
  T: ['11111','00100','00100','00100','00100','00100','00100'],
  U: ['10001','10001','10001','10001','10001','10001','01110'],
  V: ['10001','10001','10001','10001','10001','01010','00100'],
  W: ['10001','10001','10001','10101','10101','11011','10001'],
  X: ['10001','10001','01010','00100','01010','10001','10001'],
  Y: ['10001','10001','01010','00100','00100','00100','00100'],
  Z: ['11111','00001','00010','00100','01000','10000','11111'],
  ' ': ['00000','00000','00000','00000','00000','00000','00000']
};

function getIconPath(slug) {
  const key = 'si' + slug.charAt(0).toUpperCase() + slug.slice(1).toLowerCase();
  const icon = Object.values(si).find(i => i && i.slug === slug.toLowerCase()) || si[key];
  if (icon && icon.path) return icon.path;
  // Simple fallback square/code icon
  return 'M9.4 16.6L4.8 12l4.6-4.6L8 6l-6 6 6 6 1.4-1.4zm5.2 0l4.6-4.6-4.6-4.6L16 6l6 6-6 6-1.4-1.4z';
}

async function loadAvatarGrid() {
  try {
    const img = sharp('profile/avatar.jpg');
    const meta = await img.metadata();
    // Crop tightly toward upper-center face area for portrait/full-body photos
    const size = Math.min(meta.width, meta.height) * 0.45;
    const left = Math.max(0, Math.round((meta.width - size) / 2));
    const top = Math.max(0, Math.round(meta.height * 0.14));
    const safeW = Math.min(Math.round(size), meta.width - left);
    const safeH = Math.min(Math.round(size), meta.height - top);

    const { data: raw } = await img
      .extract({ left, top, width: safeW, height: safeH })
      .resize(40, 40, { fit: 'cover' })
      .grayscale()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return raw;
  } catch {
    // Fallback generated grid if avatar.jpg is missing
    const raw = Buffer.alloc(1600);
    for (let y = 0; y < 40; y++) {
      for (let x = 0; x < 40; x++) {
        const d = Math.hypot(x - 19.5, y - 19.5);
        raw[y * 40 + x] = d < 14 ? Math.round((1 - d / 16) * 230) : 20;
      }
    }
    return raw;
  }
}

const avatarRaw = await loadAvatarGrid();

function svgWrap(w, h, theme, inner, extraCss = '') {
  const c = config.colors[theme];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <style>
    text { font-family: ${FONT}; }
    @keyframes popLoop {
      0% { opacity: 0.15; transform: scale(0.8); }
      12% { opacity: 1; transform: scale(1); }
      82% { opacity: 1; transform: scale(1); }
      94%, 100% { opacity: 0.15; transform: scale(0.85); }
    }
    .sq { transform-box: fill-box; transform-origin: center; animation: popLoop 12s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) {
      .sq, .bar, .line { animation: none !important; opacity: 1 !important; transform: none !important; }
    }
    ${extraCss}
  </style>
  <rect x="1" y="1" width="${w - 2}" height="${h - 2}" rx="16" fill="${c.card}" stroke="${c.border}" stroke-width="2"/>
  ${isSample ? `<text x="${w - 24}" y="28" text-anchor="end" fill="${c.muted}" font-size="11">Sample data</text>` : ''}
  ${inner}
</svg>`;
}

function renderHeader(theme) {
  const c = config.colors[theme];
  let avatarRects = '';
  const px = 8, gap = 1.2, startX = 48, startY = 50;
  for (let y = 0; y < 40; y++) {
    for (let x = 0; x < 40; x++) {
      const val = avatarRaw[y * 40 + x] / 255;
      const idx = Math.min(4, Math.max(0, Math.floor((theme === 'dark' ? val : 1 - val) * 5)));
      const delay = ((x + y) * 0.025).toFixed(2);
      avatarRects += `<rect class="sq" style="animation-delay:${delay}s" x="${startX + x * px}" y="${startY + y * px}" width="${px - gap}" height="${px - gap}" rx="1.6" fill="${c.shades[idx]}"/>`;
    }
  }

  const name = config.headerName.toUpperCase().slice(0, 8);
  const cols = name.length * 6;
  const sqSize = 18, sqGap = 3;
  const nx = 420, ny = 88;
  let nameRects = '';
  for (let i = 0; i < name.length; i++) {
    const ch = PIXEL_FONT[name[i]] || PIXEL_FONT[' '];
    for (let r = 0; r < 7; r++) {
      for (let col = 0; col < 5; col++) {
        const on = ch[r][col] === '1';
        const gx = nx + (i * 6 + col) * (sqSize + sqGap);
        const gy = ny + r * (sqSize + sqGap);
        const fill = on ? c.shades[theme === 'dark' ? 4 : 3] : c.shades[0];
        const delay = ((i * 6 + col) * 0.04 + r * 0.02).toFixed(2);
        nameRects += `<rect class="sq" style="animation-delay:${delay}s" x="${gx}" y="${gy}" width="${sqSize}" height="${sqSize}" rx="3" fill="${fill}"/>`;
      }
    }
  }

  const inner = `
    ${avatarRects}
    ${nameRects}
    <text x="${nx}" y="286" fill="${c.text}" font-size="24" font-weight="700">${esc(config.fullName)}</text>
    <text x="${nx}" y="320" fill="${c.muted}" font-size="18">${esc(config.role)}</text>
    <text x="${nx}" y="352" fill="${c.muted}" font-size="15">● ${esc(config.location)}</text>
  `;
  return svgWrap(1280, 420, theme, inner);
}

function renderAbout(theme) {
  const c = config.colors[theme];
  const rows = config.about.map((item, idx) => {
    const y = 104 + idx * 46;
    const h = shortHash(item.message);
    const branch = idx === 0 ? `<text x="172" y="${y}" fill="${c.shades[3]}" font-size="14" font-weight="700">(HEAD -&gt; main)</text>` : '';
    const msgX = idx === 0 ? 310 : 172;
    return `
      <line x1="60" y1="${idx === 0 ? y - 4 : y - 46}" x2="60" y2="${y - 4}" stroke="${c.shades[3]}" stroke-width="2.5"/>
      <circle class="sq" style="animation-delay:${idx * 0.18}s" cx="60" cy="${y - 4}" r="6" fill="${c.shades[3]}"/>
      <text x="86" y="${y}" fill="${c.shades[theme === 'dark' ? 4 : 3]}" font-size="15">${h}</text>
      ${branch}
      <text x="${msgX}" y="${y}" fill="${c.text}" font-size="16">${esc(item.message)}</text>
      <text x="1220" y="${y}" text-anchor="end" fill="${c.muted}" font-size="14">${esc(item.date)}</text>
    `;
  }).join('');
  return svgWrap(1280, 290, theme, `
    <text x="44" y="48" fill="${c.shades[3]}" font-size="16" font-weight="700">● about</text>
    <text x="130" y="48" fill="${c.muted}" font-size="14">git log --graph</text>
    ${rows}
  `);
}

function renderStack(theme) {
  const c = config.colors[theme];
  const cols = 8;
  const tileW = 136, tileH = 112, gap = 14, sx = 44, sy = 76;
  const tiles = config.stack.map((item, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = sx + col * (tileW + gap);
    const y = sy + row * (tileH + gap);
    const p = getIconPath(item.slug);
    return `
      <g class="sq" style="animation-delay:${(i * 0.08).toFixed(2)}s">
        <rect x="${x}" y="${y}" width="${tileW}" height="${tileH}" rx="12" fill="${c.shades[0]}" stroke="${c.border}" stroke-width="1.5"/>
        <g transform="translate(${x + tileW / 2 - 18}, ${y + 22}) scale(1.5)">
          <path d="${p}" fill="${c.text}"/>
        </g>
        <text x="${x + tileW / 2}" y="${y + 88}" text-anchor="middle" fill="${c.text}" font-size="14" font-weight="600">${esc(item.name)}</text>
      </g>
    `;
  }).join('');
  const h = 92 + Math.ceil(config.stack.length / cols) * (tileH + gap);
  return svgWrap(1280, h, theme, `
    <text x="44" y="48" fill="${c.shades[3]}" font-size="16" font-weight="700">● stack</text>
    <text x="130" y="48" fill="${c.muted}" font-size="14">ls /stack (-a)</text>
    ${tiles}
  `);
}

function renderStats(theme) {
  const c = config.colors[theme];
  const items = [
    ['Commits', data.stats.commits],
    ['PRs', data.stats.prs],
    ['Issues', data.stats.issues],
    ['Stars', data.stats.stars],
    ['Repos', data.stats.repos]
  ];
  const maxLog = Math.max(...items.map(([, v]) => Math.log10(v + 1)), 1);
  let body = '';
  items.forEach(([label, val], i) => {
    const bx = 56 + i * 110;
    const blocks = Math.max(1, Math.round((Math.log10(val + 1) / maxLog) * 10));
    for (let b = 0; b < blocks; b++) {
      const by = 248 - b * 16;
      const shade = c.shades[Math.min(4, Math.floor((b / 10) * 4) + 1)];
      body += `<rect class="sq" style="animation-delay:${(i * 0.1 + b * 0.04).toFixed(2)}s" x="${bx}" y="${by}" width="64" height="12" rx="3" fill="${shade}"/>`;
    }
    body += `<text x="${bx + 32}" y="${248 - blocks * 16 - 8}" text-anchor="middle" fill="${c.text}" font-size="18" font-weight="700">${val}</text>`;
    body += `<text x="${bx + 32}" y="286" text-anchor="middle" fill="${c.muted}" font-size="13">${label}</text>`;
  });
  return svgWrap(630, 320, theme, `
    <text x="36" y="46" fill="${c.shades[3]}" font-size="16" font-weight="700">● stats</text>
    ${body}
  `);
}

function renderLanguages(theme) {
  const c = config.colors[theme];
  const palette = theme === 'dark'
    ? ['#FF5A5E', '#E1141A', '#9A1218', '#5A0D12', '#A98F8B', '#24100F']
    : ['#9A0B10', '#E1141A', '#F08A80', '#F7C6BF', '#7A5E5A', '#F1E2DD'];
  const cells = [];
  data.languages.forEach((l, idx) => {
    for (let k = 0; k < l.pct && cells.length < 100; k++) cells.push(palette[idx % palette.length]);
  });
  while (cells.length < 100) cells.push(c.shades[0]);

  let grid = '';
  for (let i = 0; i < 100; i++) {
    const x = 40 + (i % 10) * 24;
    const y = 76 + Math.floor(i / 10) * 21;
    grid += `<rect class="sq" style="animation-delay:${(i * 0.015).toFixed(2)}s" x="${x}" y="${y}" width="19" height="17" rx="3" fill="${cells[i]}"/>`;
  }
  const legend = data.languages.map((l, i) => `
    <rect x="330" y="${84 + i * 32}" width="14" height="14" rx="3" fill="${palette[i % palette.length]}"/>
    <text x="356" y="${96 + i * 32}" fill="${c.text}" font-size="15">${esc(l.name)}</text>
    <text x="580" y="${96 + i * 32}" text-anchor="end" fill="${c.muted}" font-size="15">${l.pct}%</text>
  `).join('');
  return svgWrap(630, 320, theme, `
    <text x="36" y="46" fill="${c.shades[3]}" font-size="16" font-weight="700">● languages</text>
    ${grid}
    ${legend}
  `);
}

function renderStreak(theme) {
  const c = config.colors[theme];
  const days = data.calendar.slice(-364);
  let grid = '';
  for (let i = 0; i < days.length; i++) {
    const col = Math.floor(i / 7);
    const row = i % 7;
    const count = days[i].contributionCount || 0;
    const lvl = count === 0 ? 0 : count < 2 ? 1 : count < 4 ? 2 : count < 6 ? 3 : 4;
    grid += `<rect class="sq" style="animation-delay:${(col * 0.015).toFixed(2)}s" x="${44 + col * 16}" y="${82 + row * 16}" width="13" height="13" rx="2.5" fill="${c.shades[lvl]}"/>`;
  }
  return svgWrap(1280, 230, theme, `
    <text x="44" y="48" fill="${c.shades[3]}" font-size="16" font-weight="700">● streak</text>
    ${grid}
    <text x="900" y="106" fill="${c.text}" font-size="28" font-weight="700">${data.streak.total}</text>
    <text x="900" y="128" fill="${c.muted}" font-size="13">Total contributions</text>
    <text x="900" y="170" fill="${c.shades[theme === 'dark' ? 4 : 3]}" font-size="24" font-weight="700">${data.streak.current}d</text>
    <text x="900" y="192" fill="${c.muted}" font-size="13">Current streak</text>
    <text x="1080" y="170" fill="${c.text}" font-size="24" font-weight="700">${data.streak.longest}d</text>
    <text x="1080" y="192" fill="${c.muted}" font-size="13">Longest streak</text>
  `);
}

function renderProjectsHeading(theme) {
  const c = config.colors[theme];
  return svgWrap(1280, 74, theme, `
    <text x="44" y="44" fill="${c.shades[3]}" font-size="18" font-weight="700">● projects</text>
    <text x="166" y="44" fill="${c.muted}" font-size="14">pinned repositories</text>
  `);
}

function renderProject(theme, proj) {
  const c = config.colors[theme];
  const tags = proj.tags.map((t, i) => `
    <rect x="${36 + i * 116}" y="138" width="106" height="28" rx="6" fill="${c.shades[0]}" stroke="${c.border}"/>
    <text x="${89 + i * 116}" y="157" text-anchor="middle" fill="${c.text}" font-size="12">#${esc(t)}</text>
  `).join('');
  return svgWrap(630, 195, theme, `
    <circle cx="44" cy="48" r="6" fill="${c.shades[3]}"/>
    <text x="62" y="54" fill="${c.text}" font-size="20" font-weight="700">${esc(proj.name)}</text>
    <text x="36" y="96" fill="${c.muted}" font-size="15">${esc(proj.description)}</text>
    <text x="590" y="54" text-anchor="end" fill="${c.shades[theme === 'dark' ? 4 : 3]}" font-size="13">${esc(proj.language)}</text>
    ${tags}
  `);
}

function renderLink(theme, link) {
  const c = config.colors[theme];
  const p = getIconPath(link.slug);
  return svgWrap(296, 86, theme, `
    <g transform="translate(26, 26) scale(1.4)"><path d="${p}" fill="${c.text}"/></g>
    <text x="76" y="42" fill="${c.text}" font-size="16" font-weight="700">${esc(link.name)}</text>
    <text x="76" y="64" fill="${c.muted}" font-size="12">${esc(link.handle)}</text>
  `);
}

function renderFooter(theme) {
  const c = config.colors[theme];
  let bar = '';
  for (let i = 0; i < 36; i++) {
    bar += `<rect class="sq" style="animation-delay:${(i * 0.05).toFixed(2)}s" x="${260 + i * 19}" y="38" width="14" height="16" rx="3" fill="${c.shades[Math.min(4, Math.floor(i / 8) + 1)]}"/>`;
  }
  return svgWrap(1280, 92, theme, `
    <text x="44" y="52" fill="${c.text}" font-size="15">$ git push origin main</text>
    ${bar}
    <text x="1236" y="52" text-anchor="end" fill="${c.shades[theme === 'dark' ? 4 : 3]}" font-size="15">Everything up-to-date</text>
  `);
}

const files = [
  ['header', renderHeader],
  ['about', renderAbout],
  ['stack', renderStack],
  ['stats', renderStats],
  ['languages', renderLanguages],
  ['streak', renderStreak],
  ['projects-heading', renderProjectsHeading],
  ['footer', renderFooter]
];

for (const theme of ['light', 'dark']) {
  for (const [name, fn] of files) {
    await fs.writeFile(path.join(OUT_DIR, `${name}-${theme}.svg`), fn(theme));
  }
  for (let i = 0; i < config.projects.length; i++) {
    await fs.writeFile(path.join(OUT_DIR, `project-${i}-${theme}.svg`), renderProject(theme, config.projects[i]));
  }
  for (let i = 0; i < config.links.length; i++) {
    await fs.writeFile(path.join(OUT_DIR, `link-${i}-${theme}.svg`), renderLink(theme, config.links[i]));
  }
}

const pic = (base, alt, width = '100%') => `<picture><source media="(prefers-color-scheme: dark)" srcset="profile/cards/${base}-dark.svg"><img alt="${esc(alt)}" src="profile/cards/${base}-light.svg" width="${width}"></picture>`;

const readme = `
<div align="center">

${pic('header', `${config.fullName} header`)}

${pic('about', 'About git log')}

${pic('stack', 'Tech stack')}

${pic('stats', 'GitHub stats', '49%')}
${pic('languages', 'Languages breakdown', '49%')}

${pic('streak', 'Contribution streak')}

${pic('projects-heading', 'Projects heading')}

${config.projects.map((p, i) => `<a href="${p.url}">${pic(`project-${i}`, p.name, '49%')}</a>`).join('\n')}

<br/>

${config.links.map((l, i) => `<a href="${l.url}">${pic(`link-${i}`, l.name, '23%')}</a>`).join('\n')}

${pic('footer', 'git push origin main footer')}

</div>
`.trim() + '\n';

await fs.writeFile('README.md', readme);
console.log('Rendered all light/dark SVG cards and updated README.md');
