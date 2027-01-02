import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const DATA_DIR = path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'stats.json');
const README_FILE = path.join(ROOT, 'README.md');

const USER = 'lionelvasko';
const FLAGSHIP = 'AntigravityHUD';
const CAMERA_FIX = 'asus-camera-key-fix';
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

function extractReleaseHighlight(body) {
  const lines = String(body || '').split(/\r?\n/);
  const candidates = [];
  let inNewContributors = false;

  for (const raw of lines) {
    const line = raw.trim();
    if (/^##\s+New Contributors/i.test(line)) {
      inNewContributors = true;
      continue;
    }
    if (/^##\s+/.test(line)) {
      inNewContributors = false;
      continue;
    }
    if (inNewContributors) continue;
    if (!/^[-*]\s+/.test(line)) continue;
    if (/dependabot\[bot\]/i.test(line)) continue;
    if (/full changelog/i.test(line)) continue;

    let cleaned = line
      .replace(/^[-*]\s+/, '')
      .replace(/\s+by\s+@[\w[\]-]+\s+in\s+https?:\/\/\S+$/i, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[\[\]]/g, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!cleaned) continue;
    candidates.push(cleaned);
  }

  let pick = candidates.find((c) => /^(feat|fix)(\([^)]+\))?!?:\s*/i.test(c)) || candidates[0] || 'Release update';
  if (pick.length > 92) {
    pick = `${pick.slice(0, 91).trimEnd()}…`;
  }
  return pick;
}

function defaultActivityAndReleases(fallbackTag) {
  return {
    activity: {
      totalStars: 1,
      publishedReleases: 5,
      commitsLast90d: 0,
      weeklyCommits: Array(12).fill(0),
      languages: [
        { name: 'C#', bytes: 593444, pct: 96.3 },
        { name: 'PowerShell', bytes: 22973, pct: 3.7 },
      ],
    },
    releases: [
      {
        tag: fallbackTag,
        name: `Antigravity HUD ${fallbackTag}`,
        date: '2027-01-01',
        url: `https://github.com/${USER}/${FLAGSHIP}/releases/tag/${fallbackTag}`,
        downloads: 0,
        highlight: 'Latest published release',
      },
    ],
  };
}

function fallbackData() {
  const now = new Date();
  const baseTag = 'v1.3.1';
  if (fs.existsSync(DATA_FILE)) {
    const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    delete parsed.week;
    const defaults = defaultActivityAndReleases(parsed.flagship?.latestTag || baseTag);
    return {
      generatedAt: parsed.generatedAt || now.toISOString(),
      user: {
        login: parsed.user?.login || USER,
        publicRepos: parsed.user?.publicRepos ?? 2,
        followers: parsed.user?.followers ?? 5,
        memberSince: parsed.user?.memberSince || '2022',
      },
      flagship: {
        name: parsed.flagship?.name || FLAGSHIP,
        stars: parsed.flagship?.stars ?? 0,
        forks: parsed.flagship?.forks ?? 0,
        openIssues: parsed.flagship?.openIssues ?? 0,
        downloads: parsed.flagship?.downloads ?? 0,
        latestTag: parsed.flagship?.latestTag || baseTag,
        license: parsed.flagship?.license || 'MIT',
        ciStatus: parsed.flagship?.ciStatus || 'passing',
        pushedAt: parsed.flagship?.pushedAt || now.toISOString(),
      },
      cameraFix: {
        name: parsed.cameraFix?.name || CAMERA_FIX,
        latestTag: parsed.cameraFix?.latestTag || 'v1.0.0',
        downloads: parsed.cameraFix?.downloads ?? 0,
        license: parsed.cameraFix?.license || 'MIT',
      },
      activity: parsed.activity || defaults.activity,
      releases: Array.isArray(parsed.releases) && parsed.releases.length > 0
        ? parsed.releases
        : defaults.releases,
    };
  }
  const defaults = defaultActivityAndReleases(baseTag);
  return {
    generatedAt: now.toISOString(),
    user: { login: USER, publicRepos: 2, followers: 5, memberSince: '2022' },
    flagship: {
      name: FLAGSHIP,
      stars: 1,
      forks: 0,
      openIssues: 0,
      downloads: 0,
      latestTag: baseTag,
      license: 'MIT',
      ciStatus: 'passing',
      pushedAt: now.toISOString(),
    },
    cameraFix: {
      name: CAMERA_FIX,
      latestTag: 'v1.0.0',
      downloads: 0,
      license: 'MIT',
    },
    activity: defaults.activity,
    releases: defaults.releases,
  };
}

async function collect() {
  if (OFFLINE) {
    console.log('[info] --offline mode: using cached data/stats.json');
    return fallbackData();
  }

  const base = fallbackData();
  const now = new Date();
  const weekMs = 7 * 24 * 60 * 60 * 1000;
  const sinceMs = now.getTime() - 12 * weekMs;
  const sinceIso = new Date(sinceMs).toISOString();

  try {
    const [user, publicReposRaw, repo, runs, allReleases, camReleases] = await Promise.all([
      ghGet(`https://api.github.com/users/${USER}`),
      ghGet(`https://api.github.com/users/${USER}/repos?type=public&per_page=100`),
      ghGet(`https://api.github.com/repos/${USER}/${FLAGSHIP}`),
      ghGet(`https://api.github.com/repos/${USER}/${FLAGSHIP}/actions/workflows/ci.yml/runs?branch=main&per_page=1`),
      ghGet(`https://api.github.com/repos/${USER}/${FLAGSHIP}/releases?per_page=30`),
      ghGet(`https://api.github.com/repos/${USER}/${CAMERA_FIX}/releases?per_page=10`),
    ]);

    const publicRepos = Array.isArray(publicReposRaw)
      ? publicReposRaw.filter((r) => !r.private)
      : [];
    const nonForkRepos = publicRepos.filter((r) => !r.fork);

    const totalStars = publicRepos.length > 0
      ? publicRepos.reduce((sum, r) => sum + Number(r.stargazers_count || 0), 0)
      : base.activity.totalStars;

    // Only published, non-draft, non-prerelease releases
    const publishedList = Array.isArray(allReleases)
      ? allReleases.filter((r) => !r.draft && !r.prerelease)
      : [];

    let downloads = 0;
    for (const rel of publishedList) {
      if (Array.isArray(rel.assets)) {
        for (const a of rel.assets) downloads += Number(a.download_count || 0);
      }
    }
    if (publishedList.length === 0) {
      downloads = base.flagship.downloads;
    }

    const latestPublished = publishedList[0];

    const camPublishedList = Array.isArray(camReleases)
      ? camReleases.filter((r) => !r.draft && !r.prerelease)
      : [];
    let camDownloads = 0;
    for (const rel of camPublishedList) {
      if (Array.isArray(rel.assets)) {
        for (const a of rel.assets) camDownloads += Number(a.download_count || 0);
      }
    }
    const camLatest = camPublishedList[0];
    const cameraFix = {
      name: CAMERA_FIX,
      latestTag: camLatest?.tag_name || base.cameraFix.latestTag,
      downloads: camPublishedList.length > 0 ? camDownloads : base.cameraFix.downloads,
      license: 'MIT',
    };

    const releases = publishedList.length > 0
      ? publishedList.slice(0, 5).map((rel) => {
          const relDownloads = Array.isArray(rel.assets)
            ? rel.assets.reduce((sum, a) => sum + Number(a.download_count || 0), 0)
            : 0;
          const dateStr = (rel.published_at || rel.created_at || now.toISOString()).slice(0, 10);
          return {
            tag: rel.tag_name,
            name: rel.name || `${FLAGSHIP} ${rel.tag_name}`,
            date: dateStr,
            url: rel.html_url || `https://github.com/${USER}/${FLAGSHIP}/releases/tag/${rel.tag_name}`,
            downloads: relDownloads,
            highlight: extractReleaseHighlight(rel.body),
          };
        })
      : base.releases;

    // Aggregate public repo languages and 12-week commit cadence
    const langTotals = new Map();
    const weeklyCommits = Array(12).fill(0);
    let sawLangData = false;
    let sawCommitData = false;

    await Promise.all(
      nonForkRepos.map(async (r) => {
        const [langs, commits] = await Promise.all([
          ghGet(`https://api.github.com/repos/${USER}/${r.name}/languages`),
          ghGet(`https://api.github.com/repos/${USER}/${r.name}/commits?since=${encodeURIComponent(sinceIso)}&per_page=100`),
        ]);

        if (langs && typeof langs === 'object') {
          for (const [name, bytes] of Object.entries(langs)) {
            const val = Number(bytes || 0);
            if (val > 0) {
              langTotals.set(name, (langTotals.get(name) || 0) + val);
              sawLangData = true;
            }
          }
        }

        if (Array.isArray(commits)) {
          sawCommitData = true;
          for (const c of commits) {
            const ts = Date.parse(c?.commit?.author?.date || c?.commit?.committer?.date || '');
            if (Number.isNaN(ts) || ts < sinceMs) continue;
            const ageMs = now.getTime() - ts;
            let idx = 11 - Math.floor(ageMs / weekMs);
            if (idx < 0) continue;
            if (idx > 11) idx = 11;
            weeklyCommits[idx] += 1;
          }
        }
      })
    );

    let languages = base.activity.languages;
    if (sawLangData && langTotals.size > 0) {
      const sorted = Array.from(langTotals.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4);
      const sumBytes = sorted.reduce((sum, [, b]) => sum + b, 0) || 1;
      languages = sorted.map(([name, bytes]) => ({
        name,
        bytes,
        pct: Math.round((bytes / sumBytes) * 1000) / 10,
      }));
    }

    const finalWeekly = sawCommitData ? weeklyCommits : base.activity.weeklyCommits;
    const commitsLast90d = finalWeekly.reduce((sum, n) => sum + Number(n || 0), 0);

    const latestRun = runs?.workflow_runs?.[0];
    const ciStatus = latestRun?.conclusion === 'success'
      ? 'passing'
      : latestRun?.conclusion || 'pending';

    const memberSince = user?.created_at
      ? String(new Date(user.created_at).getUTCFullYear())
      : base.user.memberSince;

    return {
      generatedAt: now.toISOString(),
      user: {
        login: user?.login || USER,
        publicRepos: user?.public_repos ?? base.user.publicRepos,
        followers: user?.followers ?? base.user.followers,
        memberSince,
      },
      flagship: {
        name: repo?.name || FLAGSHIP,
        stars: repo?.stargazers_count ?? base.flagship.stars,
        forks: repo?.forks_count ?? base.flagship.forks,
        openIssues: repo?.open_issues_count ?? 0,
        downloads,
        latestTag: latestPublished?.tag_name || base.flagship.latestTag,
        license: repo?.license?.spdx_id || 'MIT',
        ciStatus,
        pushedAt: repo?.pushed_at || base.flagship.pushedAt,
      },
      cameraFix,
      activity: {
        totalStars,
        publishedReleases: publishedList.length > 0 ? publishedList.length : base.activity.publishedReleases,
        commitsLast90d,
        weeklyCommits: finalWeekly,
        languages,
      },
      releases,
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
  const tag = data.flagship.latestTag || 'v1.3.1';
  const camTag = data.cameraFix?.latestTag || 'v1.0.0';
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
  s += `<text class="m" x="${x}" y="280" font-size="13"><tspan fill="${th.green}">public/</tspan><tspan fill="${th.textSoft}"> AntigravityHUD (${esc(tag)}) · asus-camera-key-fix (${esc(camTag)})</tspan><tspan fill="${th.border}">  ·  </tspan><tspan fill="${th.amber}">private/</tspan><tspan fill="${th.muted}"> homelab &amp; labs</tspan><tspan fill="${th.blue}"> ▋<animate attributeName="opacity" values="1;0;1" dur="1.1s" repeatCount="indefinite"/></tspan></text>`;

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
  s += `<rect x="284" y="34" width="84" height="24" rx="12" fill="${th.greenBg}" stroke="${th.green}" stroke-opacity="0.35"/>`;
  s += `<text class="m" x="326" y="50" text-anchor="middle" font-size="11" font-weight="700" fill="${th.green}">PUBLIC</text>`;

  s += `<text class="s" x="30" y="84" font-size="13.5" fill="${th.muted}">Native Windows 11 quota, trend &amp; live pricing suite — .NET 11 · WinUI 3 · Win+W · EN/HU/DE</text>`;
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
    { label: 'LATEST RELEASE', value: f.latestTag || 'v1.3.1', color: th.purple, size: 21 },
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

function getTiles(data) {
  const tag = data.flagship?.latestTag || 'v1.3.1';
  const camTag = data.cameraFix?.latestTag || 'v1.0.0';
  return [
    {
      id: 'desktop',
      badge: 'PUBLIC REPO',
      badgeKind: 'green',
      title: 'Antigravity HUD',
      line1: 'WinUI 3 dashboard, ~26 MB Fluent 2 tray, Win+W',
      line2: 'widget & modular Setup.exe (EN/HU/DE · SHA-256).',
      foot: `C# · .NET 11 · ${tag} · MIT ↗`,
    },
    {
      id: 'camerafix',
      badge: 'PUBLIC FORK',
      badgeKind: 'blue',
      title: 'ASUS Camera Key Fix',
      line1: 'Makes ASUS F10/F11 camera key cut Windows privacy',
      line2: 'with instant AsusOSD popup, LED sync & Setup.exe.',
      foot: `PowerShell · Inno Setup · ${camTag} · MIT ↗`,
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
}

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

// ---------------------------------------------------------------- 6. Public GitHub Activity & Metrics Card

function langColor(name, idx, th) {
  const key = String(name || '').toLowerCase();
  if (key === 'c#') return th.purple;
  if (key === 'powershell') return th.blue;
  if (key === 'javascript') return th.amber;
  if (key === 'typescript') return th.blue;
  if (key === 'python') return th.green;
  const fallbacks = [th.purple, th.blue, th.amber, th.teal, th.green];
  return fallbacks[idx % fallbacks.length];
}

function activityCard(data, th) {
  const W = 1000;
  const H = 276;
  const act = data.activity;
  const weeks = Array.isArray(act.weeklyCommits) && act.weeklyCommits.length === 12
    ? act.weeklyCommits
    : Array(12).fill(0);
  const peak = Math.max(...weeks, 0);
  const langs = Array.isArray(act.languages) ? act.languages.slice(0, 4) : [];

  let s = svgOpen(
    W,
    H,
    `Public GitHub metrics: ${act.totalStars} stars, ${data.flagship.downloads} release downloads, ${act.publishedReleases} published releases, ${act.commitsLast90d} commits in 12 weeks`
  );

  s += `<defs><clipPath id="langClip"><rect x="526" y="174" width="444" height="12" rx="6"/></clipPath></defs>`;
  s += `<rect x="0.5" y="0.5" width="${W - 1}" height="${H - 1}" rx="14" fill="${th.card}" stroke="${th.border}"/>`;

  // Header bar
  s += `<rect x="1" y="1" width="${W - 2}" height="40" rx="13" fill="${th.surface}"/>`;
  s += `<rect x="1" y="26" width="${W - 2}" height="15" fill="${th.surface}"/>`;
  s += `<line x1="0" y1="41" x2="${W}" y2="41" stroke="${th.border}"/>`;
  s += `<circle cx="28" cy="21" r="7" fill="${th.green}" opacity="0.20"/>`;
  s += `<circle cx="28" cy="21" r="3.5" fill="${th.green}"><animate attributeName="opacity" values="1;0.4;1" dur="2.8s" repeatCount="indefinite"/></circle>`;
  s += `<text class="m" x="44" y="25" font-size="11.5" font-weight="700" fill="${th.muted}" letter-spacing="0.9">PUBLIC GITHUB METRICS</text>`;
  s += `<text class="m" x="974" y="25" text-anchor="end" font-size="11" fill="${th.muted}">public repos only · refreshed every 6h</text>`;

  // KPI strip (4 columns)
  const kpis = [
    { label: 'PUBLIC STARS', value: fmtNum(act.totalStars), color: th.amber },
    { label: 'RELEASE DOWNLOADS', value: fmtNum(data.flagship.downloads), color: th.green },
    { label: 'PUBLISHED RELEASES', value: fmtNum(act.publishedReleases), color: th.purple },
    { label: 'COMMITS (12W)', value: fmtNum(act.commitsLast90d), color: th.blue },
  ];
  const colW = W / kpis.length;
  kpis.forEach((k, i) => {
    const cx = i * colW + 30;
    if (i > 0) {
      s += `<line x1="${i * colW}" y1="56" x2="${i * colW}" y2="116" stroke="${th.borderSoft}"/>`;
    }
    s += `<text class="m" x="${cx}" y="74" font-size="10.5" font-weight="700" fill="${th.muted}" letter-spacing="0.7">${esc(k.label)}</text>`;
    s += `<text class="m" x="${cx}" y="109" font-size="25" font-weight="700" fill="${k.color}">${esc(k.value)}</text>`;
  });

  // Divider
  s += `<line x1="0" y1="128" x2="${W}" y2="128" stroke="${th.border}"/>`;
  s += `<line x1="500" y1="142" x2="500" y2="260" stroke="${th.borderSoft}"/>`;

  // Left panel: 12-week commit cadence bars
  s += `<text class="m" x="30" y="158" font-size="10.5" font-weight="700" fill="${th.muted}" letter-spacing="0.7">PUBLIC COMMIT CADENCE (12 WEEKS)</text>`;
  s += `<text class="m" x="474" y="158" text-anchor="end" font-size="10.5" fill="${th.muted}">peak ${peak}/wk</text>`;

  const barGap = 8;
  const barAreaW = 444;
  const barW = (barAreaW - barGap * 11) / 12;
  const yBase = 234;
  const maxH = 58;
  const scaleMax = Math.max(peak, 1);

  weeks.forEach((count, i) => {
    const bx = 30 + i * (barW + barGap);
    if (count <= 0) {
      s += `<rect x="${bx.toFixed(1)}" y="${yBase - 4}" width="${barW.toFixed(1)}" height="4" rx="2" fill="${th.borderSoft}"/>`;
    } else {
      const h = Math.max(6, Math.round((count / scaleMax) * maxH));
      const fill = peak > 0 && count === peak ? th.green : th.blue;
      s += `<rect x="${bx.toFixed(1)}" y="${yBase - h}" width="${barW.toFixed(1)}" height="${h}" rx="3" fill="${fill}" opacity="0.92"/>`;
    }
  });
  s += `<text class="m" x="30" y="252" font-size="10.5" fill="${th.muted}">12w ago</text>`;
  s += `<text class="m" x="474" y="252" text-anchor="end" font-size="10.5" fill="${th.muted}">this week</text>`;

  // Right panel: Public language mix
  s += `<text class="m" x="526" y="158" font-size="10.5" font-weight="700" fill="${th.muted}" letter-spacing="0.7">PUBLIC LANGUAGE MIX</text>`;

  // Compute proportional bar widths with min 4px per non-zero segment summing to 444
  const segAreaW = 444;
  s += `<rect x="526" y="174" width="${segAreaW}" height="12" rx="6" fill="${th.borderSoft}"/>`;
  if (langs.length > 0) {
    const totalBytes = langs.reduce((sum, l) => sum + Number(l.bytes || 0), 0) || 1;
    const rawWidths = langs.map((l) => (Number(l.bytes || 0) / totalBytes) * segAreaW);
    const widths = rawWidths.map((w) => (w > 0 && w < 4 ? 4 : w));
    const widthSum = widths.reduce((sum, w) => sum + w, 0) || 1;
    const normWidths = widths.map((w) => (w / widthSum) * segAreaW);

    let sx = 526;
    s += `<g clip-path="url(#langClip)">`;
    langs.forEach((l, i) => {
      const w = i === langs.length - 1 ? 526 + segAreaW - sx : normWidths[i];
      s += `<rect x="${sx.toFixed(1)}" y="174" width="${Math.max(0, w).toFixed(1)}" height="12" fill="${langColor(l.name, i, th)}"/>`;
      sx += w;
    });
    s += `</g>`;

    // 2x2 legend grid
    langs.forEach((l, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const lx = 526 + col * 226;
      const ly = 208 + row * 22;
      const c = langColor(l.name, i, th);
      s += `<circle cx="${lx + 5}" cy="${ly - 4}" r="4" fill="${c}"/>`;
      s += `<text class="m" x="${lx + 16}" y="${ly}" font-size="11.5" fill="${th.text}">${esc(l.name)}<tspan dx="6" fill="${th.muted}">${Number(l.pct).toFixed(1)}%</tspan></text>`;
    });
  }

  s += `<text class="m" x="526" y="252" font-size="10.5" fill="${th.muted}">public repos: ${esc(data.user.publicRepos)} · followers: ${esc(data.user.followers)} · active since ${esc(data.user.memberSince || '2022')}</text>`;

  return s + '</svg>';
}

// ---------------------------------------------------------------- Marker-based README updater

function replaceMarkerSection(content, marker, replacement) {
  const startTag = `<!-- ${marker} start -->`;
  const endTag = `<!-- ${marker} end -->`;
  const startIdx = content.indexOf(startTag);
  const endIdx = content.indexOf(endTag);
  if (startIdx === -1 || endIdx === -1 || endIdx <= startIdx) {
    throw new Error(`Missing or malformed markers for "${marker}" in README.md`);
  }
  const before = content.slice(0, startIdx + startTag.length);
  const after = content.slice(endIdx);
  return `${before}\n${replacement}\n${after}`;
}

function updateReadmeReleases(data) {
  if (!fs.existsSync(README_FILE)) {
    throw new Error(`Missing README.md at ${README_FILE}`);
  }
  const releases = Array.isArray(data.releases) ? data.releases.slice(0, 5) : [];
  if (releases.length === 0) {
    console.warn('[warn] No published releases available; skipping README marker update');
    return;
  }
  const lines = releases.map((r) => {
    const dlLabel = r.downloads === 1 ? 'download' : 'downloads';
    return `- **[\`${r.tag}\`](${r.url})** · \`${r.date}\` — ${r.highlight} *(${r.downloads} ${dlLabel})*`;
  });
  const current = fs.readFileSync(README_FILE, 'utf8');
  const next = replaceMarkerSection(current, 'releases', lines.join('\n'));
  if (next !== current) {
    fs.writeFileSync(README_FILE, next, 'utf8');
    console.log('[info] updated README.md releases section');
  } else {
    console.log('[info] README.md releases section unchanged');
  }
}

// ---------------------------------------------------------------- Main

function write(name, content) {
  fs.writeFileSync(path.join(ASSETS, name), content + '\n', 'utf8');
}

const data = await collect();
const tiles = getTiles(data);
fs.mkdirSync(ASSETS, { recursive: true });
fs.mkdirSync(DATA_DIR, { recursive: true });

for (const mode of ['dark', 'light']) {
  const th = THEMES[mode];
  write(`terminal-${mode}.svg`, terminal(data, th));
  write(`antigravityhud-${mode}.svg`, flagshipCard(data, th));
  write(`activity-${mode}.svg`, activityCard(data, th));
  write(`homelab-${mode}.svg`, rack(th));
  for (const t of tiles) {
    write(`tile-${t.id}-${mode}.svg`, tile(t, th));
  }
  write(`stack-${mode}.svg`, stack(th));
}

updateReadmeReleases(data);

if (!OFFLINE) {
  let prev = null;
  if (fs.existsSync(DATA_FILE)) {
    try {
      prev = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    } catch {
      prev = null;
    }
  }
  const nextMetrics = JSON.stringify({
    user: data.user,
    flagship: data.flagship,
    cameraFix: data.cameraFix,
    activity: data.activity,
    releases: data.releases,
  });
  const prevMetrics = prev
    ? JSON.stringify({
        user: prev.user,
        flagship: prev.flagship,
        cameraFix: prev.cameraFix,
        activity: prev.activity,
        releases: prev.releases,
      })
    : null;
  if (!prev || nextMetrics !== prevMetrics) {
    fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2) + '\n', 'utf8');
    console.log('[info] stats changed; updated data/stats.json');
  } else {
    console.log('[info] stats unchanged; keeping existing data/stats.json');
  }
}
console.log('[done] generated 18 SVGs in assets/');
