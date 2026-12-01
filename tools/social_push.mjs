// Player-to-player pushes: when someone likes, shares, follows, comments, replies, adds you to a group or calls a
// group challenge, the app writes users/{uid}/inbox/{id}. This script finds inbox items newer than the last run
// and pushes them to that player's own FCM topic "u_<uid>_<type>" (type = like, comment, follow, share, group;
// the app joins only the ones switched on in Settings, v1.4+). One push per player and type per run: one item -> its own text, more -> "Ravi and 2 others ..." / "You have N new notifications".
// Items already read in the app, or older than 1 hour, are not pushed. Needs env FCM_SA. --dry = log only.
// State: tools/social_push.json = { at: newest item time already handled }.
import fs from 'node:fs';
import crypto from 'node:crypto';

const STATE = 'tools/social_push.json';
const DRY = process.argv.includes('--dry');
const BASE = 'https://firestore.googleapis.com/v1/projects/qspot4d/databases/(default)';
const CAT = { like: 'like', share: 'share', follow: 'follow', comment: 'comment', reply: 'comment', group: 'group', challenge: 'group' };
const TEXT = {
  like: ['❤️', 'liked your post'], share: ['↗️', 'shared your post'], follow: ['👤', 'started following you'],
  comment: ['💬', 'commented on your post'], reply: ['↩️', 'replied to your comment'],
  group: ['👥', 'added you to a group'], challenge: ['⚔️', 'called a group challenge'],
};

async function token(sa, scope) {
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const head = b64({ alg: 'RS256', typ: 'JWT' });
  const body = b64({ iss: sa.client_email, scope, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3000 });
  const sig = crypto.createSign('RSA-SHA256').update(`${head}.${body}`).sign(sa.private_key, 'base64url');
  const r = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `grant_type=urn:ietf:params:oauth:grant-type:jwt-bearer&assertion=${head}.${body}.${sig}` });
  if (!r.ok) throw new Error('token ' + r.status);
  return (await r.json()).access_token;
}

if (!process.env.FCM_SA) { console.log('social push: FCM_SA not set'); process.exit(0); }
const sa = JSON.parse(process.env.FCM_SA);
const st = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : null;
const now = Date.now();
if (!st) { // first run: start from now, never push old items
  if (!DRY) fs.writeFileSync(STATE, JSON.stringify({ at: now }, null, 1));
  console.log('social push: first run, starting from now'); process.exit(0);
}
const since = Math.max(st.at || 0, now - 3600e3);
const dbTok = await token(sa, 'https://www.googleapis.com/auth/datastore');

// collection-group query needs a single-field index on inbox.at; create it once if missing (builds in a few minutes)
async function ensureIndex() {
  const adm = await token(sa, 'https://www.googleapis.com/auth/cloud-platform');
  const r = await fetch(`${BASE}/collectionGroups/inbox/fields/at?updateMask=indexConfig`, {
    method: 'PATCH', headers: { authorization: `Bearer ${adm}`, 'content-type': 'application/json' },
    body: JSON.stringify({ indexConfig: { indexes: [
      { queryScope: 'COLLECTION', fields: [{ fieldPath: 'at', order: 'ASCENDING' }] },
      { queryScope: 'COLLECTION', fields: [{ fieldPath: 'at', order: 'DESCENDING' }] },
      { queryScope: 'COLLECTION_GROUP', fields: [{ fieldPath: 'at', order: 'ASCENDING' }] },
    ] } }),
  });
  console.log('social push: index request ->', r.status, r.ok ? '(building)' : await r.text());
}

const q = await fetch(`${BASE}/documents:runQuery`, {
  method: 'POST', headers: { authorization: `Bearer ${dbTok}`, 'content-type': 'application/json' },
  body: JSON.stringify({ structuredQuery: {
    from: [{ collectionId: 'inbox', allDescendants: true }],
    where: { fieldFilter: { field: { fieldPath: 'at' }, op: 'GREATER_THAN', value: { integerValue: String(since) } } },
    orderBy: [{ field: { fieldPath: 'at' }, direction: 'ASCENDING' }], limit: 300,
  } }),
});
if (!q.ok) {
  const txt = await q.text();
  console.log('social push: query', q.status, txt.slice(0, 300));
  if (/index|FAILED_PRECONDITION/i.test(txt)) await ensureIndex();
  process.exit(0);
}
const rows = (await q.json()).filter((x) => x.document).map((x) => {
  const f = x.document.fields || {};
  const uid = x.document.name.split('/documents/users/')[1].split('/')[0];
  return { uid, type: f.type?.stringValue, from: f.from?.stringValue || 'A player', fromUid: f.fromUid?.stringValue, at: Number(f.at?.integerValue || 0), read: !!f.read?.booleanValue };
});
let newest = st.at || 0;
const per = {};
for (const r of rows) {
  newest = Math.max(newest, r.at);
  if (r.read || !TEXT[r.type] || r.fromUid === r.uid || r.at > now + 60e3) continue;
  const key = `${r.uid}|${CAT[r.type]}`;
  (per[key] = per[key] || []).push(r);
}
console.log('social push: items', rows.length, 'players', Object.keys(per).length);

let fcmTok = null;
let ok = true;
for (const [key, items] of Object.entries(per)) {
  const [uid, cat] = key.split('|');
  let title; let body;
  const types = new Set(items.map((x) => x.type));
  const names = [...new Set(items.map((x) => x.from))];
  if (items.length === 1) {
    const [ic, txt] = TEXT[items[0].type];
    title = `${ic} ${items[0].from} ${txt}`; body = 'Open Q Spot 4D to see it';
  } else if (types.size === 1) {
    const [ic, txt] = TEXT[items[0].type];
    title = names.length === 1 ? `${ic} ${names[0]} ${txt}` : `${ic} ${names[0]} and ${names.length - 1} other${names.length > 2 ? 's' : ''} ${txt}`;
    body = items.length > 1 && names.length === 1 ? `${items.length} times. Open Q Spot 4D to see` : 'Open Q Spot 4D to see';
  } else {
    title = `🔔 You have ${items.length} new notifications`;
    body = `${names.slice(0, 2).join(', ')}${names.length > 2 ? ` and ${names.length - 2} more` : ''}. Open Q Spot 4D to see`;
  }
  const topic = `u_${uid.replace(/[^A-Za-z0-9_-]/g, '')}_${cat}`; // one topic per type, so the player's Settings switches apply
  console.log('PUSH', topic, title, '|', body);
  if (DRY) continue;
  if (!fcmTok) fcmTok = await token(sa, 'https://www.googleapis.com/auth/firebase.messaging');
  const r = await fetch(`https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`, {
    method: 'POST', headers: { authorization: `Bearer ${fcmTok}`, 'content-type': 'application/json' },
    body: JSON.stringify({ message: { topic, notification: { title: title.slice(0, 110), body }, data: { route: '/notifications' }, android: { priority: 'high', collapse_key: topic } } }),
  });
  if (!r.ok) { console.log('push', r.status, (await r.text()).slice(0, 200)); if (r.status >= 500) ok = false; }
}
if (ok && !DRY && newest !== st.at) fs.writeFileSync(STATE, JSON.stringify({ at: newest }, null, 1));
