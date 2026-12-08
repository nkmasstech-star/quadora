// The only automatic pushes now (old app: topic "results"; v1.4+: d_morning / d_live / d_done, each switchable in Settings), at most 3 a day, India time (IST):
//   1. morning  - 5:30 AM IST: which predictions are ready today (weekday text), yesterday's wins first if any
//   2. live     - 10 min before today's first draw goes live (SG 4:00 PM, MY 4:30 PM, GD 4:55 PM IST)
//   3. done     - 1 hour after every one of today's draws has its full result: today's wins, or "all updated"
// Run it often (every few minutes); each push goes out once per day. State: tools/daily_push.json.
// Wins = the app's official predictions (predictions.json / pred_history.json) matched against the results,
// same rule as the app (any order of the 4 digits). Needs env FCM_SA; without it, only logs. --dry = never send.
// --show <YYYY-MM-DD> prints the three texts for that IST date without sending.
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const STATE = 'tools/daily_push.json';
const DRY = process.argv.includes('--dry');
const FS_URL = 'https://firestore.googleapis.com/v1/projects/qspot4d/databases/(default)/documents/pub/manual?key=AIzaSyB-F6_5oWWZK4v6n5krWUBNSQvIMMBHk5g';
const SHORT = { magnum: 'Magnum', toto: 'Toto', damacai: 'Da Ma Cai', singapore: 'Singapore', gdlotto: 'GD Lotto' };
const ORDER = ['magnum', 'toto', 'damacai', 'singapore', 'gdlotto'];
const PRIZE = { '1st': 1, '2nd': 2, '3rd': 3, Special: 4, Consolation: 5 };
const SPECIAL = new Set(JSON.parse(fs.readFileSync('public/data/special_draws.json', 'utf8')).malaysia || []);
// draw start in UTC minutes of the day
// when the first live numbers appear on the results site (UTC minutes): GD Lotto shows its first numbers ~11:25 UTC (4:55 PM IST)
const DRAW_UTC = { singapore: 10 * 60 + 30, magnum: 11 * 60, toto: 11 * 60, damacai: 11 * 60, gdlotto: 11 * 60 + 25 };
const MKT = 'Magnum · Toto · Da Ma Cai';
const ALL = 'Magnum · Toto · Da Ma Cai · Singapore · GD Lotto';

const IST = 5.5 * 3600e3;
const istDate = (ms) => new Date(ms + IST).toISOString().slice(0, 10);
const addDays = (iso, n) => new Date(Date.parse(iso) + n * 86400e3).toISOString().slice(0, 10);
const weekday = (iso) => new Date(Date.parse(iso)).getUTCDay(); // 0 = Sunday
const istMs = (iso, h, m) => Date.parse(iso) + (h * 60 + m) * 60e3 - IST; // IST clock time -> epoch ms

// which games draw on this date
function drawsOn(iso) {
  const wd = weekday(iso);
  const out = ['gdlotto'];
  if ([0, 3, 6].includes(wd)) out.unshift('magnum', 'toto', 'damacai', 'singapore');
  else if (SPECIAL.has(iso)) out.unshift('magnum', 'toto', 'damacai');
  return out;
}

// ---------- texts ----------
function morningLine(iso) {
  const wd = weekday(iso);
  if (SPECIAL.has(iso)) return { t: 'Today GD + MKT Special draw predictions are ready', b: `GD Lotto and the ${MKT} Special draw today.` };
  if (wd === 2) return { t: 'Today GD + Tomorrow MKT predictions are ready', b: `GD Lotto today, ${MKT} for tomorrow.` };
  if (wd === 5) return { t: 'Today GD + Tomorrow MKTS predictions are ready', b: `GD Lotto today, ${MKT} · Singapore for tomorrow.` };
  if ([0, 3, 6].includes(wd)) return { t: "Today's all 4D predictions are ready", b: `${ALL}.` };
  return { t: "Today's GD Lotto predictions are ready", b: 'Open Q Spot 4D to see today\'s numbers.' };
}
function winsTitle(wins, when) {
  if (wins.length === 1) { const w = wins[0]; return `🎉 ${SHORT[w.game]} ${w.number} won ${w.prize === 'Special' || w.prize === 'Consolation' ? w.prize : w.prize + ' prize'} ${when}!`; }
  const head = wins.slice(0, 2).map((w) => `${SHORT[w.game]} ${w.number} (${w.prize})`).join(', ');
  const more = wins.length > 2 ? ` +${wins.length - 2} more wins` : '';
  return `🎉 ${when === 'today' ? "Today's" : "Yesterday's"} wins: ${head}${more}`;
}
const nice = (iso) => new Date(Date.parse(iso)).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(',', ',');
function morningMsg(iso, wins) {
  const l = morningLine(iso);
  if (wins.length) return { title: winsTitle(wins, 'yesterday'), body: `${l.t}. Open Q Spot 4D 🍀`, route: '/predictions', wins, when: `Yesterday · ${nice(addDays(iso, -1))}` };
  return { title: `🔮 ${l.t}`, body: `${l.b} Good luck! 🍀`, route: '/predictions' };
}
function liveMsg(iso) {
  const g = drawsOn(iso);
  if (g.length === 5) return { title: "🔴 Today's 4D live results start in 10 mins", body: `${ALL} 🍀`, route: '/home' };
  if (g.length === 4) return { title: '🔴 Special draw live results start in 10 mins', body: `${MKT} Special draw + GD Lotto today 🍀`, route: '/home' };
  return { title: '🔴 GD Lotto live results start in 10 mins', body: 'Open Q Spot 4D to watch live 🍀', route: '/home' };
}
function doneMsg(iso, wins) {
  if (wins.length) return { title: winsTitle(wins, 'today'), body: 'Full results updated. Check your predictions too! 🍀', route: '/predictions', wins, when: `Today · ${nice(iso)}` };
  return { title: drawsOn(iso).length === 1 ? '✅ Today\'s GD Lotto result is updated' : "✅ Today's 4D results are all updated", body: 'Check if your predictions won. Open Q Spot 4D 🍀', route: '/home' };
}

// ---------- data ----------
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
async function loadDraws() {
  const results = readJson('public/data/results.json');
  let manual = {};
  try {
    const r = await fetch(FS_URL, { signal: AbortSignal.timeout(15000) });
    if (r.ok) { const j = await r.json(); manual = JSON.parse(j.fields.json.stringValue).games || {}; }
  } catch (e) { console.log('manual doc not read:', e.message); }
  const by = {};
  for (const g of ORDER) {
    by[g] = {};
    for (const d of [...(results.games[g] || []), ...(manual[g] || [])]) if (d && d.date) by[g][d.date] = d;
  }
  return by;
}
const full = (d) => d && [d.first, d.second, d.third].every(Boolean) && (d.special || []).length >= 10 && (d.consolation || []).length >= 10;
function predFor(g, iso) {
  const cur = readJson('public/data/predictions.json').games[g];
  if (cur && cur.forDate === iso) return cur;
  return (readJson('public/data/pred_history.json').games[g] || []).find((r) => r.forDate === iso) || null;
}
function winsOn(iso, draws) {
  const norm = (s) => String(s).split('').sort().join('');
  const out = [];
  for (const g of ORDER) {
    const d = draws[g][iso]; const p = predFor(g, iso);
    if (!d || !p) continue;
    const all = [['1st', d.first], ['2nd', d.second], ['3rd', d.third], ...(d.special || []).map((n) => ['Special', n]), ...(d.consolation || []).map((n) => ['Consolation', n])];
    const seen = new Set();
    (p.numbers || []).forEach((n) => all.forEach(([prize, got]) => {
      const k = g + n + prize;
      if (got && norm(got) === norm(n) && !seen.has(k + got)) { seen.add(k + got); out.push({ game: g, number: n, prize, result: got }); }
    }));
  }
  return out.sort((a, b) => PRIZE[a.prize] - PRIZE[b.prize] || ORDER.indexOf(a.game) - ORDER.indexOf(b.game));
}

// ---------- send ----------
async function token(sa, scope = 'https://www.googleapis.com/auth/firebase.messaging') {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const body = b64({ iss: sa.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${body}`).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${head}.${body}.${sig}` });
  if (!r.ok) throw new Error('token ' + r.status);
  return (await r.json()).access_token;
}
// win-proof picture (tools/win_image.py) uploaded to Firebase Storage; on any problem the push goes without it
async function winPicture(msg, kind, sa) {
  if (!msg.wins || !msg.wins.length) return null;
  try {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'win-'));
    fs.writeFileSync(path.join(dir, 'in.json'), JSON.stringify({ when: msg.when, wins: msg.wins }));
    execFileSync('python3', ['tools/win_image.py', path.join(dir, 'in.json'), path.join(dir, 'out.png')], { stdio: 'inherit', timeout: 60000 });
    const png = fs.readFileSync(path.join(dir, 'out.png'));
    if (DRY || !sa) { fs.copyFileSync(path.join(dir, 'out.png'), `/tmp/win-${kind}.png`); console.log('picture at', `/tmp/win-${kind}.png`); return null; }
    const tok = await token(sa, 'https://www.googleapis.com/auth/devstorage.read_write');
    const bucket = 'qspot4d.firebasestorage.app';
    const name = `push/win-${istDate(Date.now())}-${kind}-${Date.now()}.png`;
    const dl = crypto.randomUUID();
    const b = 'qspotwin' + Date.now();
    const meta = JSON.stringify({ name, contentType: 'image/png', cacheControl: 'public, max-age=604800', metadata: { firebaseStorageDownloadTokens: dl } });
    const body = Buffer.concat([Buffer.from(`--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${b}\r\nContent-Type: image/png\r\n\r\n`), png, Buffer.from(`\r\n--${b}--`)]);
    const r = await fetch(`https://storage.googleapis.com/upload/storage/v1/b/${bucket}/o?uploadType=multipart`, { method: 'POST', headers: { authorization: `Bearer ${tok}`, 'content-type': `multipart/related; boundary=${b}` }, body });
    if (!r.ok) { console.log('picture upload', r.status, (await r.text()).slice(0, 200)); return null; }
    return `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(name)}?alt=media&token=${dl}`;
  } catch (e) { console.log('picture failed:', e.message); return null; }
}

async function send(msg, kind) {
  console.log('PUSH', JSON.stringify({ title: msg.title, body: msg.body, wins: (msg.wins || []).length }));
  const sa = process.env.FCM_SA ? JSON.parse(process.env.FCM_SA) : null;
  const image = await winPicture(msg, kind, sa);
  if (DRY) return true;
  if (!sa) { console.log('FCM_SA not set: not sent'); return false; }
  const at = await token(sa);
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST', headers: { authorization: `Bearer ${at}`, 'content-type': 'application/json' },
    body: JSON.stringify({ message: { condition: `'results' in topics || 'd_${kind}' in topics`, notification: { title: msg.title, body: msg.body, ...(image ? { image } : {}) }, data: { route: msg.route }, android: { priority: 'high', ...(image ? { notification: { image } } : {}) } } }),
  });
  console.log('push ->', r.status);
  if (!r.ok) console.log(await r.text());
  return r.ok;
}

// ---------- main ----------
const draws = await loadDraws();
const si = process.argv.indexOf('--show');
if (si > 0) {
  const iso = process.argv[si + 1];
  console.log(iso, ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday(iso)], 'draws:', drawsOn(iso).join(','));
  console.log('1 morning', morningMsg(iso, winsOn(addDays(iso, -1), draws)));
  console.log('2 live   ', liveMsg(iso));
  console.log('3 done   ', doneMsg(iso, winsOn(iso, draws)));
  if (process.argv.includes('--testpic')) { const sa = process.env.FCM_SA ? JSON.parse(process.env.FCM_SA) : null; const m = doneMsg(iso, winsOn(iso, draws)); console.log('TEST PICTURE URL', await winPicture(m, 'test', sa)); }
  if (process.argv.includes('--pics')) { await winPicture(morningMsg(iso, winsOn(addDays(iso, -1), draws)), 'morning', null); await winPicture(doneMsg(iso, winsOn(iso, draws)), 'done', null); }
  process.exit(0);
}

const now = Date.now();
const today = istDate(now);
const st = fs.existsSync(STATE) ? readJson(STATE) : {};
const S = st.day === today ? st : { day: today };
let changed = st.day !== today;

// 1. morning: 5:30 AM to 9:00 AM IST
if (!S.morning && now >= istMs(today, 5, 30) && now < istMs(today, 9, 0)) {
  if (await send(morningMsg(today, winsOn(addDays(today, -1), draws)), 'morning')) { S.morning = now; changed = true; }
} else if (!S.morning && now >= istMs(today, 9, 0)) { S.morning = 'skipped'; changed = true; }

// 2. live: from 10 min before the first draw until that draw starts
const firstUtc = Math.min(...drawsOn(today).map((g) => DRAW_UTC[g]));
const firstMs = Date.parse(today) + firstUtc * 60e3; // IST date == UTC date at these afternoon hours
if (!S.live && now >= firstMs - 10 * 60e3 && now < firstMs + 5 * 60e3) {
  if (await send(liveMsg(today), 'live')) { S.live = now; changed = true; }
} else if (!S.live && now >= firstMs + 5 * 60e3) { S.live = 'skipped'; changed = true; }

// 3. done: 1 hour after all of today's draws are complete (only until 11 PM IST)
if (!S.done) {
  const complete = drawsOn(today).every((g) => full(draws[g][today]));
  if (complete && !S.completeAt) { S.completeAt = now; changed = true; console.log('all results in for', today); }
  if (S.completeAt && now >= S.completeAt + 3600e3 && now < istMs(today, 23, 0)) {
    if (await send(doneMsg(today, winsOn(today, draws)), 'done')) { S.done = now; changed = true; }
  } else if (now >= istMs(today, 23, 0)) { S.done = 'skipped'; changed = true; }
}

console.log('daily push state', JSON.stringify(S));
if (changed && !DRY) fs.writeFileSync(STATE, JSON.stringify(S, null, 1));
