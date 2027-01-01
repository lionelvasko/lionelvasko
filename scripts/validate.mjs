import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const ASSETS = path.join(ROOT, 'assets');
const DATA_FILE = path.join(ROOT, 'data', 'stats.json');
const README_FILE = path.join(ROOT, 'README.md');

const EXPECTED_BASES = [
  'terminal',
  'antigravityhud',
  'homelab',
  'tile-desktop',
  'tile-installer',
  'tile-homelab',
  'tile-systems',
  'stack',
];
const MODES = ['dark', 'light'];
const EXPECTED_SVGS = EXPECTED_BASES.flatMap((base) =>
  MODES.map((mode) => `${base}-${mode}.svg`)
).sort();

const BARE_AMP_RE = /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/;
const SECRET_PATTERNS = [
  `${'gh'}p_`,
  `${'gh'}o_`,
  `${'gh'}u_`,
  `${'gh'}s_`,
  `${'gh'}r_`,
  `${'github'}_pat_`,
  'BEGIN [A-Z ]*' + 'PRIVATE KEY',
];
const SECRET_RE = new RegExp(`(?:${SECRET_PATTERNS.join('|')})`);

const errors = [];
function fail(msg) {
  errors.push(msg);
}

// 1. Expected SVG inventory & dark/light symmetry
if (!fs.existsSync(ASSETS)) {
  fail(`Missing assets directory: ${ASSETS}`);
} else {
  const actualSvgs = fs
    .readdirSync(ASSETS)
    .filter((f) => f.endsWith('.svg'))
    .sort();

  const expectedSet = new Set(EXPECTED_SVGS);
  const actualSet = new Set(actualSvgs);

  for (const name of EXPECTED_SVGS) {
    if (!actualSet.has(name)) fail(`Missing expected SVG: assets/${name}`);
  }
  for (const name of actualSvgs) {
    if (!expectedSet.has(name)) fail(`Unexpected SVG in assets/: assets/${name}`);
  }

  // 2. SVG sanity checks
  for (const name of actualSvgs) {
    const filePath = path.join(ASSETS, name);
    const content = fs.readFileSync(filePath, 'utf8').trim();
    if (!content) {
      fail(`Empty SVG file: assets/${name}`);
      continue;
    }
    if (!content.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')) {
      fail(`SVG missing standard root <svg xmlns=...>: assets/${name}`);
    }
    if (!content.endsWith('</svg>')) {
      fail(`SVG does not end with </svg>: assets/${name}`);
    }
    if (!content.includes('viewBox="')) {
      fail(`SVG missing viewBox attribute: assets/${name}`);
    }
    if (!content.includes('role="img"')) {
      fail(`SVG missing role="img" accessibility attribute: assets/${name}`);
    }
    if (!content.includes('<title>') || !content.includes('</title>')) {
      fail(`SVG missing <title>...</title> element: assets/${name}`);
    }
    if (BARE_AMP_RE.test(content)) {
      fail(`SVG contains unescaped bare '&': assets/${name}`);
    }
  }
}

// 3. README.md integrity
if (!fs.existsSync(README_FILE)) {
  fail('Missing README.md');
} else {
  const readme = fs.readFileSync(README_FILE, 'utf8');

  if (/\breceipt\b/i.test(readme) || /my week,\s*logged/i.test(readme)) {
    fail('README.md still contains removed receipt / "My week, logged" reference');
  }

  // Every src / srcset / relative href (scripts/ or assets/) must exist
  const refPatterns = [
    /(?:src|srcset)="([^"]+)"/g,
    /href="((?:scripts|assets)\/[^"]+)"/g,
  ];
  for (const re of refPatterns) {
    let match;
    while ((match = re.exec(readme)) !== null) {
      const rel = match[1];
      if (!rel.startsWith('http://') && !rel.startsWith('https://')) {
        const target = path.join(ROOT, rel);
        if (!fs.existsSync(target)) {
          fail(`Broken local reference in README.md: ${rel}`);
        }
      }
    }
  }

  // Every <picture> block must pair dark <source> with matching light <img>
  const pictureRe = /<picture>([\s\S]*?)<\/picture>/g;
  let picMatch;
  let picCount = 0;
  while ((picMatch = pictureRe.exec(readme)) !== null) {
    picCount += 1;
    const block = picMatch[1];
    const darkMatch = block.match(/media="\(prefers-color-scheme:\s*dark\)"[^>]*srcset="([^"]+)"/);
    const imgMatch = block.match(/<img[^>]*src="([^"]+)"/);
    if (!darkMatch) {
      fail(`README.md <picture> #${picCount} missing prefers-color-scheme: dark <source>`);
      continue;
    }
    if (!imgMatch) {
      fail(`README.md <picture> #${picCount} missing fallback <img>`);
      continue;
    }
    const darkPath = darkMatch[1];
    const lightPath = imgMatch[1];
    if (!darkPath.endsWith('-dark.svg')) {
      fail(`README.md <picture> #${picCount} dark srcset should end with -dark.svg: ${darkPath}`);
    } else if (darkPath.replace(/-dark\.svg$/, '-light.svg') !== lightPath) {
      fail(`README.md <picture> #${picCount} dark/light mismatch: ${darkPath} vs ${lightPath}`);
    }
  }
  if (picCount === 0) {
    fail('README.md contains no <picture> elements');
  }
}

// 4. data/stats.json schema
if (!fs.existsSync(DATA_FILE)) {
  fail('Missing data/stats.json');
} else {
  let stats;
  try {
    stats = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch (err) {
    fail(`Invalid JSON in data/stats.json: ${err.message}`);
  }
  if (stats && typeof stats === 'object') {
    if (typeof stats.generatedAt !== 'string' || Number.isNaN(Date.parse(stats.generatedAt))) {
      fail('data/stats.json missing valid ISO generatedAt timestamp');
    }
    if (stats.user?.login !== 'lionelvasko') {
      fail(`data/stats.json user.login must be "lionelvasko", got ${JSON.stringify(stats.user?.login)}`);
    }
    if (typeof stats.user?.publicRepos !== 'number' || Number.isNaN(stats.user.publicRepos)) {
      fail('data/stats.json user.publicRepos must be a number');
    }
    if (stats.flagship?.name !== 'AntigravityHUD') {
      fail(`data/stats.json flagship.name must be "AntigravityHUD", got ${JSON.stringify(stats.flagship?.name)}`);
    }
    if (typeof stats.flagship?.latestTag !== 'string' || !/^v\d+\.\d+\.\d+/.test(stats.flagship.latestTag)) {
      fail(`data/stats.json flagship.latestTag must match /^v\\d+\\.\\d+\\.\\d+/, got ${JSON.stringify(stats.flagship?.latestTag)}`);
    }
    if (typeof stats.flagship?.downloads !== 'number' || Number.isNaN(stats.flagship.downloads)) {
      fail('data/stats.json flagship.downloads must be a number');
    }
    if (typeof stats.flagship?.ciStatus !== 'string' || !stats.flagship.ciStatus.trim()) {
      fail('data/stats.json flagship.ciStatus must be a non-empty string');
    }
    if (stats.flagship?.license !== 'MIT') {
      fail(`data/stats.json flagship.license must be "MIT", got ${JSON.stringify(stats.flagship?.license)}`);
    }
    if ('week' in stats) {
      fail('data/stats.json must not contain stale "week" key');
    }
  }
}

// 5. Secret hygiene scan
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walk(full));
    } else if (entry.isFile()) {
      results.push(full);
    }
  }
  return results;
}

const filesToScan = [
  README_FILE,
  ...walk(path.join(ROOT, 'scripts')),
  ...walk(ASSETS),
  ...walk(path.join(ROOT, 'data')),
  ...walk(path.join(ROOT, '.github')),
];

for (const file of filesToScan) {
  if (!fs.existsSync(file)) continue;
  const content = fs.readFileSync(file, 'utf8');
  if (SECRET_RE.test(content)) {
    const rel = path.relative(ROOT, file);
    fail(`Potential secret pattern detected in ${rel}`);
  }
}

if (errors.length > 0) {
  console.error(`[fail] validation failed with ${errors.length} error(s):`);
  for (const err of errors) {
    console.error(`  - ${err}`);
  }
  process.exit(1);
}

console.log(`[ok] validated ${EXPECTED_SVGS.length} SVGs, README.md, data/stats.json, and secret hygiene`);
