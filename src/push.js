// Push notifications. Native app only; follows Settings > Notifications (master switch + one switch per type).
// Each type is its own FCM topic, so the server never needs to know a player's choices:
//  - app pushes to everyone: d_morning (5:30 AM), d_live (before the first live draw), d_done (after all results)
//  - other players: u_<uid>_like, _comment, _follow, _share, _group (only while logged in)
// The old single topic "results" (v1.3 and before) is left, so nobody gets the daily pushes twice.
import { Capacitor } from '@capacitor/core';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase.js';
import { npAll, NP_DAILY, NP_SOCIAL } from './data/alerts.js';

const KEY = 'qd_topics'; // topics this phone is subscribed to now (JSON list)
let busy = false; let again = false;

function wanted() {
  if (localStorage.getItem('qd_notif') === '0') return [];
  const np = npAll();
  const out = NP_DAILY.filter(([k]) => np[k]).map(([k]) => `d_${k}`);
  const u = auth.currentUser;
  if (u) { const id = u.uid.replace(/[^A-Za-z0-9_-]/g, ''); NP_SOCIAL.filter(([k]) => np[k]).forEach(([k]) => out.push(`u_${id}_${k}`)); }
  return out;
}

async function sync() {
  if (!Capacitor.isNativePlatform()) return;
  if (busy) { again = true; return; }
  busy = true;
  try {
    const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
    const want = wanted();
    if (want.length) {
      let p = await FirebaseMessaging.checkPermissions();
      if (p.receive !== 'granted') p = await FirebaseMessaging.requestPermissions();
      if (p.receive !== 'granted') return;
    }
    let have = []; try { have = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { have = []; }
    if (!localStorage.getItem('qd_topics_v14')) { have = [...new Set([...have, 'results', localStorage.getItem('qd_utopic')].filter(Boolean))]; }
    for (const tp of have.filter((x) => !want.includes(x))) await FirebaseMessaging.unsubscribeFromTopic({ topic: tp }).catch(() => {});
    for (const tp of want.filter((x) => !have.includes(x))) await FirebaseMessaging.subscribeToTopic({ topic: tp });
    localStorage.setItem(KEY, JSON.stringify(want));
    localStorage.setItem('qd_topics_v14', '1'); localStorage.removeItem('qd_utopic');
  } catch (e) { /* push is optional; the app works without it */ } finally {
    busy = false;
    if (again) { again = false; setTimeout(sync, 500); }
  }
}

// Tapping a push opens the page it is about (data.route, e.g. /game/magnum or /notifications).
const ROUTE_OK = /^\/(game|prediction)\/[a-z]+$|^\/predictions$|^\/home$|^\/notifications$|^\/community$|^\/user\/[A-Za-z0-9_-]+$|^\/group\/[A-Za-z0-9]+$/;
async function listenTaps() {
  if (!Capacitor.isNativePlatform()) return;
  try {
    const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
    await FirebaseMessaging.addListener('notificationActionPerformed', (e) => {
      const d = (e && e.notification && e.notification.data) || {};
      const r = typeof d.route === 'string' ? d.route : '';
      const go = () => { location.hash = ROUTE_OK.test(r) ? r : '/home'; };
      setTimeout(go, 600); // let the app finish opening first
    });
  } catch (e) { /* optional */ }
}

// admin phone: daily summary of reported comments (topic "admin")
export async function subscribeAdmin() {
  if (!Capacitor.isNativePlatform()) return;
  try { const { FirebaseMessaging } = await import('@capacitor-firebase/messaging'); await FirebaseMessaging.subscribeToTopic({ topic: 'admin' }); } catch (e) { /* optional */ }
}

export function initPush() {
  listenTaps();
  setTimeout(() => { sync(); onAuthStateChanged(auth, () => sync()); }, 4000); // after the splash, so the permission prompt does not fight it
  window.addEventListener('qd-notif', sync);
}
