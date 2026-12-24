import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const DATA_DIR = path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'stats.json');

const USER = 'lionelvasko';
const FLAGSHIP = 'AntigravityHUD';
const OFFLINE = process.argv.includes('--offline');
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

const MONO = "'Cascadia Code','JetBrains Mono',ui-monospace,SFMono-Regular,Menlo,Consolas,monospace";
const SANS = "-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif";

const THEMES = {
  dark: {
    canvas: '#0d1117',
    card: '#161b22',
    surface: '#1c222b',
    recessed: '#0d1117',
    border: '#30363d',
    borderSoft: '#21262d',
    text: '#e6edf3',
    textSoft: '#c9d1d9',
    muted: '#8b949e',
    green: '#3fb950',
    greenBg: 'rgba(63,185,80,0.14)',
    blue: '#58a6ff',
    blueBg: 'rgba(88,166,255,0.14)',
    purple: '#a371f7',
    purpleBg: 'rgba(163,113,247,0.14)',
    amber: '#d29922',
    amberBg: 'rgba(210,153,34,0.14)',
    teal: '#39c5cf',
    red: '#f85149',
    pillBg: '#21262d',
    pillBorder: '#30363d',
    dotClose: '#ff5f56',
    dotMin: '#ffbd2e',
    dotMax: '#27c93f',
    paper: '#ebe7dc',
    paperStroke: '#30363d',
    ink: '#22201c',
    inkSoft: '#625d52',
    keyBlue: '#79c0ff',
    strGreen: '#7ee787',
    punct: '#8b949e',
  },
  light: {
    canvas: '#ffffff',
    card: '#f6f8fa',
    surface: '#eaeef2',
    recessed: '#ffffff',
    border: '#d0d7de',
    borderSoft: '#e1e6ec',
    text: '#1f2328',
    textSoft: '#31363c',
    muted: '#656d76',
    green: '#1a7f37',
    greenBg: 'rgba(26,127,55,0.10)',
    blue: '#0969da',
    blueBg: 'rgba(9,105,218,0.10)',
    purple: '#8250df',
    purpleBg: 'rgba(130,80,223,0.10)',
    amber: '#9a6700',
    amberBg: 'rgba(154,103,0,0.10)',
    teal: '#0598bc',
    red: '#cf222e',
    pillBg: '#eff2f5',
    pillBorder: '#d0d7de',
    dotClose: '#ff5f56',
    dotMin: '#ffbd2e',
    dotMax: '#27c93f',
    paper: '#fffdf7',
    paperStroke: '#d8d3c4',
    ink: '#22201c',
    inkSoft: '#666156',
    keyBlue: '#0550ae',
    strGreen: '#116329',
    punct: '#656d76',
  },
};

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtNum(n) {
  if (n == null || Number.isNaN(Number(n))) return '0';
  const v = Number(n);
  if (v >= 1000) return `${(v / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(v);
}

function fmtDate(iso) {
  if (!iso) return '?';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '?';
  const dd = String(d.getUTCDate()).padStart(2, '0');
  const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = d.getUTCFullYear();
  return `${dd}.${mm}.${yyyy}`;
}

async function ghGet(url) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': `${USER}-profile-generator`,
  };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  const res = await fetch(url, { headers });
  if (!res.ok) {
    console.warn(`[warn] ${res.status} for ${url}`);
    return null;
  }
  return res.json();
}

function fallbackData() {
  if (fs.existsSync(DATA_FILE)) {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  }
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 6 * 86400_000);
  return {
    generatedAt: now.toISOString(),
    user: { login: USER, publicRepos: 2, followers: 5 },
    flagship: {
      name: FLAGSHIP,
      stars: 0,
      forks: 0,
      openIssues: 0,
      downloads: 2,
      latestTag: 'v1.1.0',
      license: 'MIT',
      ciStatus: 'passing',
      pushedAt: now.toISOString(),
    },
    week: {
      from: weekAgo.toISOString().slice(0, 10),
      to: now.toISOString().slice(0, 10),
      commits: 0,
      prsMerged: 0,
      releases: 1,
      issuesClosed: 0,
    },
  };
}

async function collect() {
  if (OFFLINE) {
    console.log('[info] --offline mode: using cached data/stats.json');
    return fallbackData();
  }

  const base = fallbackData();
  const now = new Date();
  const weekAgo = new Date(now.getTime() - 7 * 86400_000);
  const weekStart = new Date(now.getTime() - 6 * 86400_000);

  try {
    const [user, repo, release, runs, commits, prs] = await Promise.all([
      ghGet(`https://api.github.com/users/${USER}`),
      ghGet(`https://api.github.com/repos/${USER}/${FLAGSHIP}`),
      ghGet(`https://api.github.com/repos/${USER}/${FLAGSHIP}/releases/latest`),
      ghGet(`https://api.github.com/repos/${USER}/${FLAGSHIP}/actions/workflows/ci.yml/runs?branch=main&per_page=1`),
      ghGet(`https://api.github.com/repos/${USER}/${FLAGSHIP}/commits?since=${encodeURIComponent(weekAgo.toISOString())}&per_page=100`),
      ghGet(`https://api.github.com/repos/${USER}/${FLAGSHIP}/pulls?state=closed&per_page=50`),
    ]);

    const allReleases = await ghGet(`https://api.github.com/repos/${USER}/${FLAGSHIP}/releases?per_page=30`);

    let downloads = 0;
    let releasesThisWeek = 0;
    if (Array.isArray(allReleases)) {
      for (const rel of allReleases) {
        if (Array.isArray(rel.assets)) {
          for (const a of rel.assets) downloads += Number(a.download_count || 0);
        }
        const pub = rel.published_at ? new Date(rel.published_at) : null;
        if (pub && pub >= weekAgo) releasesThisWeek += 1;
      }
    } else if (release && Array.isArray(release.assets)) {
      for (const a of release.assets) downloads += Number(a.download_count || 0);
    }

    const latestRun = runs?.workflow_runs?.[0];
    const ciStatus = latestRun?.conclusion === 'success'
      ? 'passing'
      : latestRun?.conclusion || 'pending';

    let commitsThisWeek = 0;
    if (Array.isArray(commits)) {
      commitsThisWeek = commits.filter((c) => {
        const login = c?.author?.login || '';
        return login.toLowerCase() !== 'dependabot[bot]';
      }).length;
    }

    let prsMergedThisWeek = 0;
    if (Array.isArray(prs)) {
      prsMergedThisWeek = prs.filter((p) => {
        if (!p.merged_at) return false;
        return new Date(p.merged_at) >= weekAgo;
      }).length;
    }

    // Count closed public issues (excluding PRs)
    const closedIssues = await ghGet(`https://api.github.com/repos/${USER}/${FLAGSHIP}/issues?state=closed&since=${encodeURIComponent(weekAgo.toISOString())}&per_page=50`);
    let issuesClosedThisWeek = 0;
    if (Array.isArray(closedIssues)) {
      issuesClosedThisWeek = closedIssues.filter((i) => !i.pull_request).length;
    }

    return {
      generatedAt: now.toISOString(),
      user: {
        login: user?.login || USER,
        publicRepos: user?.public_repos ?? base.user.publicRepos,
        followers: user?.followers ?? base.user.followers,
      },
      flagship: {
        name: repo?.name || FLAGSHIP,
        stars: repo?.stargazers_count ?? base.flagship.stars,
        forks: repo?.forks_count ?? base.flagship.forks,
        openIssues: repo?.open_issues_count ?? 0,
        downloads,
        latestTag: release?.tag_name || base.flagship.latestTag,
        license: repo?.license?.spdx_id || 'MIT',
        ciStatus,
        pushedAt: repo?.pushed_at || base.flagship.pushedAt,
      },
      week: {
        from: weekStart.toISOString().slice(0, 10),
        to: now.toISOString().slice(0, 10),
        commits: commitsThisWeek,
        prsMerged: prsMergedThisWeek,
        releases: releasesThisWeek,
        issuesClosed: issuesClosedThisWeek,
      },
    };
  } catch (err) {
    console.warn('[warn] Falling back to cached stats:', err.message);
    return base;
  }
}

function svgOpen(w, h, label, extraCss = '') {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}"><title>${esc(label)}</title><style>.m{font-family:${MONO}}.s{font-family:${SANS}}${extraCss}</style>`;
}

// ---------------------------------------------------------------- 1. Terminal Header

function terminal(data, th) {
  const W = 1000;
  const H = 312;
  const tag = data.flagship.latestTag || 'v1.1.0';
  let s = svgOpen(W, H, 'Terminal: whoami prints Lionel Vasko, developer and homelab tinkerer in Hungary');

  s += `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14" fill="${th.card}" stroke="${th.border}"/>`;
  // Title bar
  s += `<rect x="1" y="1" width="${W - 2}" height="42" rx="13" fill="${th.surface}"/>`;
  s += `<rect x="1" y="28" width="${W - 2}" height="15" fill="${th.surface}"/>`;
  s += `<line x1="0" y1="43" x2="${W}" y2="43" stroke="${th.border}"/>`;
  s += `<circle cx="24" cy="22" r="6" fill="${th.dotClose}" opacity="0.9"/>`;
  s += `<circle cx="44" cy="22" r="6" fill="${th.dotMin}" opacity="0.9"/>`;
  s += `<circle cx="64" cy="22" r="6" fill="${th.dotMax}" opacity="0.9"/>`;
  s += `<text class="m" x="${W / 2}" y="26" text-anchor="middle" font-size="12" fill="${th.muted}">${USER}@hungary: ~</text>`;

  // Lines
  const x = 32;
  s += `<text class="m" x="${x}" y="82" font-size="14"><tspan fill="${th.green}" font-weight="700">$</tspan><tspan fill="${th.muted}"> whoami</tspan></text>`;
  s += `<text class="s" x="${x}" y="122" font-size="34" font-weight="700" fill="${th.text}" letter-spacing="-0.6">Lionel Vaskó</text>`;
  s += `<text class="m" x="${x}" y="150" font-size="13.5" fill="${th.muted}">23 · developer &amp; homelab tinkerer · Hungary</text>`;

  s += `<text class="m" x="${x}" y="190" font-size="14"><tspan fill="${th.green}" font-weight="700">$</tspan><tspan fill="${th.muted}"> cat currently.txt</tspan></text>`;
  s += `<text class="m" x="${x}" y="216" font-size="13.5" fill="${th.textSoft}">native Windows 11 tools (<tspan fill="${th.blue}">.NET 11</tspan> · <tspan fill="${th.purple}">WinUI 3</tspan>)  ·  <tspan fill="${th.green}">Proxmox</tspan> homelab  ·  cloud &amp; automation</text>`;

  s += `<text class="m" x="${x}" y="254" font-size="14"><tspan fill="${th.green}" font-weight="700">$</tspan><tspan fill="${th.muted}"> ls --visibility</tspan></text>`;
  s += `<text class="m" x="${x}" y="280" font-size="13.5"><tspan fill="${th.green}">public/</tspan><tspan fill="${th.textSoft}"> AntigravityHUD (${esc(tag)})</tspan><tspan fill="${th.border}">   ·   </tspan><tspan fill="${th.amber}">private/</tspan><tspan fill="${th.muted}"> home server, labs &amp; workflows</tspan><tspan fill="${th.blue}"> ▋<animate attributeName="opacity" values="1;0;1" dur="1.1s" repeatCount="indefinite"/></tspan></text>`;

  return s + '</svg>';
}

// ---------------------------------------------------------------- 2. Flagship Project Card

function gaugeArc(cx, cy, r, pct, color, trackColor, label, valText, th) {
  const circ = 2 * Math.PI * r;
  const dash = circ * (pct / 100);
  const gap = circ - dash;
  return [
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${trackColor}" stroke-width="5"/>`,
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-dasharray="${dash.toFixed(1)} ${gap.toFixed(1)}" transform="rotate(-90 ${cx} ${cy})"/>`,
    `<text class="m" x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${th.text}">${esc(valText)}</text>`,
    `<text class="m" x="${cx}" y="${cy + r + 15}" text-anchor="middle" font-size="9.5" fill="${th.muted}">${esc(label)}</text>`,
  ].join('');
}

function flagshipCard(data, th) {
  const W = 1000;
  const H = 228;
  const f = data.flagship;
  const ciOk = f.ciStatus === 'passing';
  const ciColor = ciOk ? th.green : th.amber;

  let s = svgOpen(
    W,
    H,
    `Antigravity HUD in numbers: ${f.latestTag}, ${f.stars} stars, ${f.downloads} downloads, ~26 MB idle RAM, ${f.license} license, CI ${f.ciStatus}`
  );

  s += `<defs><linearGradient id="accentGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${th.green}"/><stop offset="50%" stop-color="${th.blue}"/><stop offset="100%" stop-color="${th.purple}"/></linearGradient></defs>`;
  s += `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14" fill="${th.card}" stroke="${th.border}"/>`;
  // Top accent bar
  s += `<rect x="1" y="1" width="${W - 2}" height="4" rx="2" fill="url(#accentGrad)" opacity="0.9"/>`;

  // Header left
  s += `<circle cx="38" cy="48" r="8" fill="${th.green}" opacity="0.20"/>`;
  s += `<circle cx="38" cy="48" r="4" fill="${th.green}"><animate attributeName="opacity" values="1;0.45;1" dur="2.8s" repeatCount="indefinite"/></circle>`;
  s += `<text class="s" x="56" y="55" font-size="24" font-weight="700" fill="${th.text}" letter-spacing="-0.4">Antigravity HUD</text>`;
  s += `<rect x="252" y="34" width="84" height="24" rx="12" fill="${th.greenBg}" stroke="${th.green}" stroke-opacity="0.35"/>`;
  s += `<text class="m" x="294" y="50" text-anchor="middle" font-size="11" font-weight="700" fill="${th.green}">PUBLIC</text>`;

  s += `<text class="s" x="30" y="84" font-size="13.5" fill="${th.muted}">Native Windows 11 quota, trend &amp; live API pricing suite — .NET 11 · WinUI 3 (Mica Alt) · Win+W</text>`;
  s += `<text class="m" x="30" y="109" font-size="12" fill="${th.blue}">github.com/${USER}/${FLAGSHIP}</text>`;

  // Mini radial gauges on the right (signature nod to Antigravity HUD UI)
  s += gaugeArc(756, 66, 24, 86, th.green, th.borderSoft, 'G.5h', '86%', th);
  s += gaugeArc(828, 66, 24, 78, th.teal, th.borderSoft, 'G.wk', '78%', th);
  s += gaugeArc(900, 66, 24, 100, th.blue, th.borderSoft, 'C.5h', '100%', th);
  s += `<text class="m" x="954" y="65" font-size="10" fill="${th.muted}" text-anchor="middle">UI</text>`;
  s += `<text class="m" x="954" y="79" font-size="9" fill="${th.muted}" text-anchor="middle">HUD</text>`;

  // Divider
  s += `<line x1="0" y1="132" x2="${W}" y2="132" stroke="${th.border}"/>`;

  // Stats strip (5 columns)
  const cols = [
    { label: 'LATEST RELEASE', value: f.latestTag || 'v1.1.0', color: th.purple, size: 21 },
    { label: 'GITHUB STARS', value: fmtNum(f.stars), color: th.text, size: 21 },
    { label: 'RELEASE DOWNLOADS', value: fmtNum(f.downloads), color: th.text, size: 21 },
    { label: 'TRAY IDLE RAM', value: '~26 MB', color: th.green, size: 21 },
    { label: 'CI · LICENSE', value: `${f.ciStatus} · ${f.license}`, color: ciColor, size: 17.5 },
  ];

  const colW = W / cols.length;
  cols.forEach((c, i) => {
    const cx = colW * i + 26;
    if (i > 0) {
      s += `<line x1="${colW * i}" y1="148" x2="${colW * i}" y2="${H - 18}" stroke="${th.borderSoft}"/>`;
    }
    s += `<text class="m" x="${cx}" y="164" font-size="10.5" font-weight="700" fill="${th.muted}" letter-spacing="0.6">${esc(c.label)}</text>`;
    s += `<text class="m" x="${cx}" y="197" font-size="${c.size}" font-weight="700" fill="${c.color}">${esc(c.value)}</text>`;
  });

  return s + '</svg>';
}

// ---------------------------------------------------------------- 3. Homelab Rack SVG

function rack(th) {
  const W = 1000;
  const H = 344;
  let s = svgOpen(W, H, 'Homelab rack: Proxmox home server running self-hosted containers, automation, cloud labs, dev tools and private apps');

  s += `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14" fill="${th.card}" stroke="${th.border}"/>`;
  // Rack header
  s += `<text class="m" x="30" y="34" font-size="11.5" font-weight="700" fill="${th.muted}" letter-spacing="0.9">HOME LAB · HUNGARY</text>`;
  s += `<text class="m" x="970" y="34" text-anchor="end" font-size="11.5" fill="${th.muted}">self-hosted infrastructure · overview only</text>`;
  s += `<line x1="0" y1="48" x2="${W}" y2="48" stroke="${th.border}"/>`;

  // Rack rails frame
  s += `<rect x="30" y="64" width="940" height="226" rx="10" fill="${th.recessed}" stroke="${th.border}"/>`;
  // Mounting ears/screws
  for (const sy of [80, 146, 212, 274]) {
    s += `<circle cx="44" cy="${sy}" r="3" fill="${th.border}"/>`;
    s += `<circle cx="956" cy="${sy}" r="3" fill="${th.border}"/>`;
  }

  // Unit 1: PROXMOX VE node
  s += `<rect x="60" y="80" width="880" height="60" rx="6" fill="${th.surface}" stroke="${th.border}"/>`;
  s += `<circle cx="84" cy="110" r="8.5" fill="${th.green}" opacity="0.20"/>`;
  s += `<circle cx="84" cy="110" r="4.5" fill="${th.green}"><animate attributeName="opacity" values="1;0.45;1" dur="2.6s" repeatCount="indefinite"/></circle>`;
  s += `<text class="m" x="104" y="106" font-size="14" font-weight="700" fill="${th.text}" letter-spacing="0.6">PROXMOX VE</text>`;
  s += `<text class="m" x="104" y="125" font-size="11.5" fill="${th.muted}">home server hypervisor · VMs &amp; LXC containers · local-first</text>`;
  // Drive bays / vents on right
  for (let i = 0; i < 6; i++) {
    const vx = 720 + i * 33;
    s += `<rect x="${vx}" y="94" width="24" height="32" rx="3" fill="${th.recessed}" stroke="${th.border}"/>`;
    s += `<circle cx="${vx + 6}" cy="102" r="2" fill="${i < 4 ? th.green : th.muted}" opacity="0.85"/>`;
    s += `<line x1="${vx + 5}" y1="112" x2="${vx + 19}" y2="112" stroke="${th.border}" stroke-width="1.5"/>`;
    s += `<line x1="${vx + 5}" y1="118" x2="${vx + 19}" y2="118" stroke="${th.border}" stroke-width="1.5"/>`;
  }

  // Unit 2: Self-hosted workloads tray
  s += `<text class="m" x="62" y="166" font-size="10.5" font-weight="700" fill="${th.muted}" letter-spacing="0.7">WORKLOADS (HIGH-LEVEL)</text>`;
  const bays = [
    { name: 'containers', sub: 'docker stacks', dot: th.green, dur: '3.4s' },
    { name: 'automation', sub: 'workflows', dot: th.blue, dur: '3.0s' },
    { name: 'cloud labs', sub: 'devops / test', dot: th.purple, dur: '3.8s' },
    { name: 'dev tools', sub: 'builds & ci', dot: th.green, dur: '2.9s' },
    { name: 'personal', sub: 'notes & apps', dot: th.muted, dur: '4.2s' },
  ];
  const gap = 14;
  const bayW = (880 - gap * (bays.length - 1)) / bays.length;
  bays.forEach((b, i) => {
    const bx = 60 + i * (bayW + gap);
    s += `<rect x="${bx}" y="176" width="${bayW}" height="56" rx="6" fill="${th.surface}" stroke="${th.border}"/>`;
    s += `<circle cx="${bx + 18}" cy="196" r="6.5" fill="${b.dot}" opacity="0.20"/>`;
    s += `<circle cx="${bx + 18}" cy="196" r="3.5" fill="${b.dot}"><animate attributeName="opacity" values="1;0.5;1" dur="${b.dur}" repeatCount="indefinite"/></circle>`;
    s += `<text class="m" x="${bx + 32}" y="200" font-size="12.5" font-weight="700" fill="${th.text}">${esc(b.name)}</text>`;
    s += `<text class="m" x="${bx + 18}" y="220" font-size="11" fill="${th.muted}">${esc(b.sub)}</text>`;
  });

  // Unit 3: Privacy / boundary unit
  s += `<rect x="60" y="244" width="880" height="34" rx="5" fill="${th.surface}" stroke="${th.borderSoft}"/>`;
  s += `<circle cx="84" cy="261" r="4" fill="${th.amber}"/>`;
  s += `<text class="m" x="102" y="265" font-size="11.5" font-weight="700" fill="${th.textSoft}" letter-spacing="0.5">PRIVATE BOUNDARY</text>`;
  s += `<text class="m" x="266" y="265" font-size="11.5" fill="${th.muted}">no hostnames, IPs, credentials, or private repo names published here</text>`;

  // Footer legend
  s += `<circle cx="38" cy="316" r="4.5" fill="${th.green}"/><text class="m" x="50" y="320" font-size="11.5" fill="${th.muted}">core infra</text>`;
  s += `<circle cx="152" cy="316" r="4.5" fill="${th.blue}"/><text class="m" x="164" y="320" font-size="11.5" fill="${th.muted}">automation</text>`;
  s += `<circle cx="272" cy="316" r="4.5" fill="${th.purple}"/><text class="m" x="284" y="320" font-size="11.5" fill="${th.muted}">experiments</text>`;
  s += `<circle cx="398" cy="316" r="4.5" fill="${th.amber}"/><text class="m" x="410" y="320" font-size="11.5" fill="${th.muted}">stays private</text>`;
  s += `<text class="m" x="970" y="320" text-anchor="end" font-size="11.5" fill="${th.muted}">only public projects are linked above</text>`;

  return s + '</svg>';
}

// ---------------------------------------------------------------- 4. 2x2 Project & Focus Tiles

const TILES = [
  {
    id: 'desktop',
    badge: 'PUBLIC REPO',
    badgeKind: 'green',
    title: 'Antigravity HUD',
    line1: 'WinUI 3 + Mica Alt Windows 11 desktop suite',
    line2: 'with 4 vector charts, live pricing & Win+W widget.',
    foot: 'C# · .NET 11 · MIT ↗',
  },
  {
    id: 'installer',
    badge: 'RELEASE',
    badgeKind: 'blue',
    title: 'Tray & Modular Setup',
    line1: '~26 MB WPF acrylic flyout (Win+Alt+A) and',
    line2: 'Fluent 2 Setup.exe with SHA-256 auto-update.',
    foot: 'latest installer · GitHub Packages ↗',
  },
  {
    id: 'homelab',
    badge: 'PRIVATE',
    badgeKind: 'amber',
    title: 'Proxmox Home Server',
    line1: 'Self-hosted virtualization box at home running',
    line2: 'container stacks, local tools & daily lab setups.',
    foot: 'proxmox · docker · linux',
  },
  {
    id: 'systems',
    badge: 'PRIVATE',
    badgeKind: 'purple',
    title: 'Cloud & Automation',
    line1: 'Distributed application engineering, Python',
    line2: 'scripting, CI/CD pipelines & workflow automation.',
    foot: 'devops · distributed systems · workflows',
  },
];

function tile(t, th) {
  const W = 490;
  const H = 148;
  const palette = {
    green: { fg: th.green, bg: th.greenBg },
    blue: { fg: th.blue, bg: th.blueBg },
    amber: { fg: th.amber, bg: th.amberBg },
    purple: { fg: th.purple, bg: th.purpleBg },
  }[t.badgeKind];

  const badgeW = t.badge.length * 7.2 + 20;
  let s = svgOpen(W, H, `${t.title}: ${t.line1} ${t.line2}`);
  s += `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="12" fill="${th.card}" stroke="${th.border}"/>`;
  s += `<text class="s" x="24" y="40" font-size="18" font-weight="700" fill="${th.text}" letter-spacing="-0.2">${esc(t.title)}</text>`;
  s += `<rect x="${W - 24 - badgeW}" y="22" width="${badgeW}" height="22" rx="11" fill="${palette.bg}" stroke="${palette.fg}" stroke-opacity="0.35"/>`;
  s += `<text class="m" x="${W - 24 - badgeW / 2}" y="37" text-anchor="middle" font-size="10" font-weight="700" fill="${palette.fg}">${esc(t.badge)}</text>`;

  s += `<text class="s" x="24" y="72" font-size="13.5" fill="${th.muted}">${esc(t.line1)}</text>`;
  s += `<text class="s" x="24" y="92" font-size="13.5" fill="${th.muted}">${esc(t.line2)}</text>`;

  s += `<line x1="24" y1="112" x2="${W - 24}" y2="112" stroke="${th.borderSoft}"/>`;
  s += `<text class="m" x="24" y="132" font-size="11.5" fill="${palette.fg}">${esc(t.foot)}</text>`;
  return s + '</svg>';
}

// ---------------------------------------------------------------- 5. Tech Stack Card

function stack(th) {
  const W = 1000;
  const H = 228;
  const desktop = ['C#', '.NET 11', 'WinUI 3', 'WPF / Fluent 2', 'PowerShell', 'GitHub Actions'];
  const homelab = ['Proxmox', 'Docker', 'Linux', 'Python', 'Distributed Apps', 'Automation'];

  function renderPills(x0, y0, items, color, bg) {
    let out = '';
    let x = x0;
    let y = y0;
    for (const item of items) {
      const w = Math.max(76, item.length * 8.2 + 28);
      if (x + w > x0 + 444) {
        x = x0;
        y += 42;
      }
      out += `<rect x="${x}" y="${y}" width="${w}" height="32" rx="8" fill="${bg}" stroke="${color}" stroke-opacity="0.30"/>`;
      out += `<text class="m" x="${x + w / 2}" y="${y + 20}" text-anchor="middle" font-size="12.5" font-weight="600" fill="${th.text}">${esc(item)}</text>`;
      x += w + 10;
    }
    return out;
  }

  let s = svgOpen(W, H, 'Tech stack: C#, .NET 11, WinUI 3, WPF, PowerShell, GitHub Actions, Proxmox, Docker, Linux, Python, Distributed Apps, Automation');
  s += `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14" fill="${th.card}" stroke="${th.border}"/>`;
  s += `<rect x="1" y="1" width="${W - 2}" height="38" rx="13" fill="${th.surface}"/>`;
  s += `<rect x="1" y="24" width="${W - 2}" height="15" fill="${th.surface}"/>`;
  s += `<line x1="0" y1="39" x2="${W}" y2="39" stroke="${th.border}"/>`;
  s += `<text class="m" x="24" y="24" font-size="12" fill="${th.muted}">~/lionel/stack.json</text>`;
  s += `<text class="m" x="${W - 24}" y="24" text-anchor="end" font-size="11" fill="${th.muted}">UTF-8 · JSON</text>`;

  s += `<line x1="500" y1="54" x2="500" y2="${H - 20}" stroke="${th.borderSoft}"/>`;

  s += `<text class="m" x="30" y="72" font-size="12.5"><tspan font-weight="700" fill="${th.keyBlue}">"desktop_and_public"</tspan><tspan fill="${th.punct}">: [</tspan></text>`;
  s += renderPills(30, 88, desktop, th.blue, th.blueBg);
  s += `<text class="m" x="30" y="196" font-size="12.5" fill="${th.punct}">],</text>`;

  s += `<text class="m" x="528" y="72" font-size="12.5"><tspan font-weight="700" fill="${th.strGreen}">"homelab_and_cloud"</tspan><tspan fill="${th.punct}">: [</tspan></text>`;
  s += renderPills(528, 88, homelab, th.green, th.greenBg);
  s += `<text class="m" x="528" y="196" font-size="12.5" fill="${th.punct}">]</text>`;

  return s + '</svg>';
}

// ---------------------------------------------------------------- 6. Weekly Activity Receipt

function receipt(data, th) {
  const w = data.week || {};
  const f = data.flagship || {};
  const W = 460;
  const COLS = 44;
  const FS = 13;
  const LH = 21;
  const pad = (l, r) => l + ' '.repeat(Math.max(1, COLS - l.length - r.length)) + r;
  const center = (t) => ' '.repeat(Math.max(0, Math.floor((COLS - t.length) / 2))) + t;
  const rule = '-'.repeat(COLS);

  const lines = [
    ['b', center("LIONEL'S HUD & LAB")],
    ['s', center('Hungary · public activity only')],
    ['s', center(`${fmtDate(w.from)} - ${fmtDate(w.to)}`)],
    ['', rule],
    ['s', pad('METRIC', 'COUNT')],
    ['', pad('PUBLIC COMMITS (7D)', String(w.commits ?? 0))],
    ['', pad('PRS MERGED (7D)', String(w.prsMerged ?? 0))],
    ['', pad('RELEASES SHIPPED (7D)', String(w.releases ?? 0))],
    ['', pad('ISSUES CLOSED (7D)', String(w.issuesClosed ?? 0))],
    ['', pad('LATEST RELEASE', String(f.latestTag || 'v1.1.0'))],
    ['', pad('RELEASE DOWNLOADS', fmtNum(f.downloads ?? 0))],
    ['', pad('PUBLIC REPOS', String(data.user?.publicRepos ?? 2))],
    ['', rule],
    ['', pad('TELEMETRY SENT', '0.00 B')],
    ['', pad('ADS / PAYWALLS', '0.00')],
    ['', pad('PRIVATE REPOS LISTED', '0')],
    ['', rule],
    ['b', pad('SUBSCRIPTION', 'FREE (MIT)')],
    ['s', pad('POWERED BY', 'COFFEE + .NET 11')],
    ['', ''],
    ['s', center('local-first. homelab-friendly.')],
    ['s', center('thanks for stopping by!')],
  ];

  const top = 32;
  const H = top + lines.length * LH + 88;
  const x0 = 38;

  let s = svgOpen(W, H, `This week on GitHub (public only): ${w.commits ?? 0} commits, ${w.prsMerged ?? 0} PRs merged, ${w.releases ?? 0} releases shipped.`);
  const pts = [];
  for (let x = 0; x <= W; x += 12) pts.push([x, 7], [Math.min(x + 6, W), 0]);
  for (let x = W; x >= 0; x -= 12) pts.push([x, H - 7], [Math.max(x - 6, 0), H]);
  const shape = 'M' + pts.map(([px, py]) => `${px} ${py}`).join('L') + 'Z';

  s += `<path d="${shape}" fill="${th.paper}" stroke="${th.paperStroke}"/>`;
  lines.forEach(([kind, text], i) => {
    const fill = kind === 's' ? th.inkSoft : th.ink;
    const fw = kind === 'b' ? ' font-weight="700"' : '';
    s += `<text class="m" x="${x0}" y="${top + 16 + i * LH}" xml:space="preserve" font-size="${FS}" fill="${fill}"${fw}>${esc(text)}</text>`;
  });

  // Deterministic barcode from public stats
  let bx = x0 + 36;
  const by = top + lines.length * LH + 12;
  let seed = ((w.commits || 3) * 31 + (w.prsMerged || 1) * 17 + (f.downloads || 2) * 13) | 0;
  while (bx < W - x0 - 36) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const bw = 1 + (seed % 3);
    s += `<rect x="${bx}" y="${by}" width="${bw}" height="34" fill="${th.ink}"/>`;
    bx += bw + 2 + ((seed >> 4) % 3);
  }
  s += `<text class="m" x="${W / 2}" y="${by + 52}" text-anchor="middle" font-size="10.5" fill="${th.inkSoft}">github.com/${USER}  ·  #${(w.to || '').replace(/-/g, '')}</text>`;
  return s + '</svg>';
}

// ---------------------------------------------------------------- Main

function write(name, content) {
  fs.writeFileSync(path.join(ASSETS, name), content + '\n', 'utf8');
}

const data = await collect();
fs.mkdirSync(ASSETS, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

for (const mode of ['dark', 'light']) {
  const th = THEMES[mode];
  write(`terminal-${mode}.svg`, terminal(data, th));
  write(`antigravityhud-${mode}.svg`, flagshipCard(data, th));
  write(`homelab-${mode}.svg`, rack(th));
  for (const t of TILES) {
    write(`tile-${t.id}-${mode}.svg`, tile(t, th));
  }
  write(`stack-${mode}.svg`, stack(th));
  write(`receipt-${mode}.svg`, receipt(data, th));
}

if (!OFFLINE) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2) + '\n', 'utf8');
}
console.log('[done] generated 18 SVGs in assets/');
