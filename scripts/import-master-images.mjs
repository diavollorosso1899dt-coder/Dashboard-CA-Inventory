/**
 * Import gambar "Insert > Image in Cell" dari XLSX Master Aset ke Supabase
 * Storage + manifest item-images/manifest.json.
 *
 * CSV export tidak membawa gambar jenis ini, jadi gambar diekstrak dari XLSX.
 *
 * Pemakaian:
 *   node scripts/import-master-images.mjs --limit 5
 *   node scripts/import-master-images.mjs --match "kuas bakaran"
 *   node scripts/import-master-images.mjs
 *   node scripts/import-master-images.mjs --force
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { unzipSync, strFromU8 } from 'fflate';
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';

const arg = (name, fallback = '') => {
  const i = process.argv.indexOf(name);
  return i >= 0 ? String(process.argv[i + 1] || '').trim() : fallback;
};
const LIMIT = Math.max(0, Number(arg('--limit', '0')) || 0);
const MATCH = arg('--match', '').toLowerCase();
const FORCE = process.argv.includes('--force');

const SOURCES = [
  { region: 'KALBAR', file: process.env.TEMP + '\\opencode\\master.xlsx' },
  { region: 'JABO', file: process.env.TEMP + '\\opencode\\master-jabo.xlsx' },
];

function loadEnv() {
  const text = readFileSync('.env.local', 'utf8');
  const env = {};
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

function decodeXml(text) {
  return String(text || '')
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function sharedStrings(xml) {
  const list = [];
  for (const m of xml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
    list.push(
      decodeXml(
        [...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((x) => x[1]).join('')
      )
    );
  }
  return list;
}

function parseNames(sheetXml, strings) {
  const byRow = new Map();
  for (const rm of sheetXml.matchAll(/<row r="(\d+)"[^>]*>([\s\S]*?)<\/row>/g)) {
    const row = Number(rm[1]);
    const cell = rm[2].match(new RegExp(`<c r="I${row}"[^>]*>([\\s\\S]*?)</c>`));
    if (!cell) continue;
    const shared = cell[1].match(/<v>(\d+)<\/v>/);
    let name = '';
    if (shared) name = strings[Number(shared[1])] || '';
    else {
      const inline = cell[1].match(/<is>([\s\S]*?)<\/is>/);
      if (inline) {
        name = [...inline[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)]
          .map((x) => decodeXml(x[1]))
          .join('');
      }
    }
    name = name.trim();
    if (name) byRow.set(row, name);
  }
  return byRow;
}

function parseAnchors(drawingXml, relsXml) {
  const rels = new Map();
  for (const m of relsXml.matchAll(/Id="([^"]+)"[^>]*Target="([^"]+)"/g)) {
    rels.set(m[1], m[2]);
  }
  const anchors = [];
  for (const block of drawingXml.matchAll(
    /<xdr:(?:oneCellAnchor|twoCellAnchor)>([\s\S]*?)<\/xdr:(?:oneCellAnchor|twoCellAnchor)>/g
  )) {
    const from = block[1].match(
      /<xdr:from>[\s\S]*?<xdr:col>(\d+)<\/xdr:col>[\s\S]*?<xdr:row>(\d+)<\/xdr:row>[\s\S]*?<\/xdr:from>/
    );
    const embed = block[1].match(/r:embed="([^"]+)"/);
    if (!from || !embed) continue;
    const target = rels.get(embed[1]);
    if (!target) continue;
    anchors.push({
      col: Number(from[1]),
      row: Number(from[2]),
      media: target.replace(/^\.\.\//, 'xl/'),
    });
  }
  return anchors;
}

function readTextEntries(file) {
  const zip = unzipSync(new Uint8Array(readFileSync(file)), {
    filter: (f) =>
      f.name === 'xl/sharedStrings.xml' ||
      f.name === 'xl/worksheets/sheet1.xml' ||
      f.name === 'xl/drawings/drawing1.xml' ||
      f.name === 'xl/drawings/_rels/drawing1.xml.rels',
  });
  const get = (n) => strFromU8(zip[n] || new Uint8Array());
  const names = parseNames(get('xl/worksheets/sheet1.xml'), sharedStrings(get('xl/sharedStrings.xml')));
  const anchors = parseAnchors(
    get('xl/drawings/drawing1.xml'),
    get('xl/drawings/_rels/drawing1.xml.rels')
  ).filter((a) => a.col === 12);
  return { names, anchors };
}

async function compress(buffer) {
  let out = await sharp(buffer)
    .rotate()
    .resize({ width: 760, height: 760, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 75, mozjpeg: true })
    .toBuffer();
  if (out.length > 100 * 1024) {
    out = await sharp(buffer)
      .rotate()
      .resize({ width: 560, height: 560, fit: 'inside', withoutEnlargement: true })
      .jpeg({ quality: 62, mozjpeg: true })
      .toBuffer();
  }
  return out;
}

async function mapLimit(items, limit, worker) {
  let index = 0;
  const results = new Array(items.length);
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index;
      index += 1;
      results[current] = await worker(items[current], current);
    }
  });
  await Promise.all(runners);
  return results;
}

async function main() {
  const env = loadEnv();
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error('Supabase env tidak lengkap di .env.local');
  const supabase = createClient(url, key, { auth: { persistSession: false } });

  const plans = [];
  const seen = new Set();
  for (const source of SOURCES) {
    const { names, anchors } = readTextEntries(source.file);
    for (const anchor of anchors) {
      const name = names.get(anchor.row + 1);
      if (!name) continue;
      const keyName = name.trim().toLowerCase();
      if (seen.has(keyName)) continue;
      seen.add(keyName);
      plans.push({ region: source.region, name: name.trim(), media: anchor.media });
    }
  }

  const { data: manifestFile } = await supabase.storage.from('item-images').download('manifest.json');
  let manifest = {};
  if (manifestFile) {
    try {
      manifest = JSON.parse(await manifestFile.text());
    } catch {
      manifest = {};
    }
  }

  let candidates = plans.filter((p) => !MATCH || p.name.toLowerCase().includes(MATCH));
  if (!FORCE) candidates = candidates.filter((p) => !manifest[p.name.toLowerCase()]);
  if (LIMIT > 0) candidates = candidates.slice(0, LIMIT);

  console.log(
    `Total ${plans.length} item bergambar; diproses ${candidates.length}` +
      `${MATCH ? ` (filter: ${MATCH})` : ''}${FORCE ? ' [force]' : ''}.`
  );

  const report = [];
  let uploaded = 0;
  let failed = 0;

  for (const source of SOURCES) {
    const regionPlans = candidates.filter((p) => p.region === source.region);
    if (regionPlans.length === 0) continue;
    const needed = new Set(regionPlans.map((p) => p.media));
    console.log(`Membuka ${source.region}: ${regionPlans.length} gambar...`);
    const zip = unzipSync(new Uint8Array(readFileSync(source.file)), {
      filter: (f) => needed.has(f.name),
    });

    await mapLimit(regionPlans, 4, async (plan) => {
      try {
        const raw = zip[plan.media];
        if (!raw) throw new Error('media tidak ditemukan di zip');
        const jpeg = await compress(Buffer.from(raw));
        const hash = createHash('sha1')
          .update(`${plan.name}|${plan.media}|${jpeg.length}`)
          .digest('hex')
          .slice(0, 10);
        const path = `master-sheet/${plan.region.toLowerCase()}/${hash}.jpg`;
        const { error } = await supabase.storage
          .from('item-images')
          .upload(path, jpeg, {
            contentType: 'image/jpeg',
            upsert: true,
            cacheControl: '31536000',
          });
        if (error) throw error;
        const publicUrl = supabase.storage.from('item-images').getPublicUrl(path).data.publicUrl;
        manifest[plan.name.toLowerCase()] = publicUrl;
        report.push({ ...plan, path, publicUrl, bytes: jpeg.length });
        uploaded += 1;
        if (uploaded % 25 === 0) console.log(`  upload ${uploaded}/${candidates.length}...`);
      } catch (err) {
        failed += 1;
        report.push({ ...plan, error: err?.message || String(err) });
      }
    });
  }

  const manifestBody = Buffer.from(JSON.stringify(manifest, null, 2));
  const { error: manifestError } = await supabase.storage
    .from('item-images')
    .upload('manifest.json', manifestBody, {
      contentType: 'application/json',
      upsert: true,
      cacheControl: '60',
    });
  if (manifestError) throw manifestError;

  mkdirSync('scratch', { recursive: true });
  writeFileSync('scratch/master-image-import-report.json', JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ planned: plans.length, processed: candidates.length, uploaded, failed }, null, 2));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});