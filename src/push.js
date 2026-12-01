// Push notifications. Native app only; follows the Settings notification switch.
//  - topic "results": the 3 daily app pushes (5:30 AM, before live, after all results)
//  - topic "u_<uid>": this player's own pushes when another player likes, follows, comments, replies, shares or adds them to a group
import { Capacitor } from '@capacitor/core';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from './firebase.js';

const TOPIC = 'results';
let on = null; // last state we told Firebase
let userTopic = null; // personal topic this phone is subscribed to now

async function syncUser() {
  if (!Capacitor.isNativePlatform()) return;
  const want = localStorage.getItem('qd_notif') !== '0' && auth.currentUser ? `u_${auth.currentUser.uid.replace(/[^A-Za-z0-9_-]/g, '')}` : null;
  const last = userTopic || localStorage.getItem('qd_utopic') || null;
  if (want === last) { userTopic = want; return; }
  try {
    const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
    if (last) await FirebaseMessaging.unsubscribeFromTopic({ topic: last }).catch(() => {});
    if (want) {
      const p = await FirebaseMessaging.checkPermissions();
      if (p.receive !== 'granted') return; // sync() asks for permission; we try again after it
      await FirebaseMessaging.subscribeToTopic({ topic: want });
    }
    userTopic = want;
    if (want) localStorage.setItem('qd_utopic', want); else localStorage.removeItem('qd_utopic');
  } catch (e) { /* optional */ }
}

async function sync() {
  if (!Capacitor.isNativePlatform()) return;
  const want = localStorage.getItem('qd_notif') !== '0';
  if (want === on) return;
  try {
    const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
    if (want) {
      let p = await FirebaseMessaging.checkPermissions();
      if (p.receive !== 'granted') p = await FirebaseMessaging.requestPermissions();
      if (p.receive !== 'granted') return;
      await FirebaseMessaging.subscribeToTopic({ topic: TOPIC });
    } else {
      await FirebaseMessaging.unsubscribeFromTopic({ topic: TOPIC });
    }
    on = want;
  } catch (e) { /* push is optional; the app works without it */ }
  syncUser();
}

// Tapping a push opens the page it is about (data.route, e.g. /game/magnum or /prediction/toto).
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
  setTimeout(sync, 4000); // after the splash, so the permission prompt does not fight it
  window.addEventListener('qd-notif', sync);
  onAuthStateChanged(auth, () => { if (on !== null) syncUser(); }); // log in / log out: join or leave the personal topic
}
