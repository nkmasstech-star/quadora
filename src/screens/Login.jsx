import { useState } from 'preact/hooks';
import { Logo } from '../icons.jsx';
import { t } from '../i18n.js';
import { googleSignIn, syncCloudProfile } from '../data/account.js';
import { webSignIn } from '../firebase.js';
import { go } from '../App.jsx';
import { Capacitor } from '@capacitor/core';

export function Login({ onGuest, onAuth, toast }) {
  const [err, setErr] = useState('');
  const [detail, setDetail] = useState('');
  const [busy, setBusy] = useState(''); // '' | 'wait' (Google sheet open) | 'setup' (account picked, creating account)
  // The phone opens the real Google sign-in; the same Google token signs in Firestore so posts and votes belong to the player.
  const google = async () => {
    if (busy) return;
    setErr(''); setDetail('');
    if (Capacitor.isNativePlatform()) {
      setBusy('wait');
      try {
        const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
        const res = await FirebaseAuthentication.signInWithGoogle();
        setBusy('setup');
        const u = res && res.user;
        if (!u || !u.email) { setErr('Google sign-in did not return an email. Please try again.'); return; }
        const idToken = res.credential && res.credential.idToken;
        const accessToken = res.credential && res.credential.accessToken;
        if (!idToken && !accessToken) { setErr('Google sign-in did not return a token. Please try again.'); return; }
        const fb = await webSignIn(idToken, accessToken);
        const r = googleSignIn({ uid: fb.uid, name: u.displayName || 'Player', email: u.email, dob: null });
        if (r.error) { setErr(r.error); return; }
        onAuth(await syncCloudProfile(r.user));
      } catch (e) {
        const m = String((e && e.message) || e || '');
        // show the real reason in small text so a Play-build problem (key / SHA / network) can be told apart.
        // "cancel" is shown too: a wrong SHA / OAuth setup often comes back as a cancel with no account sheet.
        const code = (e && (e.code || (e.data && e.data.code))) || '';
        setErr(/cancel/i.test(m) ? 'Sign-in was cancelled or no Google account was offered. Please try again.' : 'Google sign-in failed. Check your internet and try again.');
        setDetail(`${code ? code + ': ' : ''}${m}`.slice(0, 180));
      } finally { setBusy(''); }
      return;
    }
    if (import.meta.env.DEV) { const r = googleSignIn({ name: 'Nehru', email: 'nehru@test.com', dob: null }); if (!r.error) onAuth(r.user); return; }
    setErr('Please use the Q Spot 4D Android app to sign in.');
  };
  return (
    <div class="login">
      <svg class="rings" aria-hidden="true" width="320" height="320" viewBox="0 0 320 320">
        <circle cx="160" cy="160" r="150" fill="none" stroke="#E8B94A" stroke-opacity="0.12" stroke-width="2" />
        <circle cx="160" cy="160" r="110" fill="none" stroke="#E8B94A" stroke-opacity="0.08" stroke-width="2" />
        <circle cx="160" cy="160" r="70" fill="none" stroke="#E8B94A" stroke-opacity="0.06" stroke-width="2" />
      </svg>

      <div class="brand" style="gap:14px">
        <Logo size={52} />
        <div>
          <div class="display" style="font-weight:800;font-size:32px;line-height:1;letter-spacing:-0.5px;color:var(--gold-text)">Q Spot</div>
          <div style="margin-top:4px;font-weight:700;font-size:15px">Nehroopa 4D Predictions</div>
          <div class="sub" style="margin-top:1px;font-size:12px">{t('Analysis · Results · Predictions')}</div>
        </div>
      </div>

      <div style="margin-top:44px">
        <h1>{t('Welcome')}</h1>
        <p class="sub" style="font-size:14px;margin:6px 0 0;line-height:1.5">
          {t('Log in with Google to post, like, comment, follow players, join groups and play the Lucky Game. A new account is created automatically.')}
        </p>
      </div>

      <div style="margin-top:28px;display:flex;flex-direction:column;gap:12px">
        {err && <div class="form-err" role="alert">{t(err)}{detail && <div style="font-size:11px;opacity:.75;margin-top:4px;word-break:break-word">{detail}</div>}</div>}
        <button type="button" class="btn" onClick={google} disabled={!!busy}>{busy ? t('Signing in…') : t('Continue with Google')}</button>
        <button type="button" class="btn ghost" onClick={onGuest}>{t('Not now')}</button>
        <div class="meta" style="text-align:center;font-size:12px;line-height:1.5">{t('Without login you can still see predictions, results, analysis and the Community feed.')}</div>
      </div>

      {busy === 'setup' && (
        <div class="login-busy" role="status" aria-live="polite">
          <div class="lb-card">
            <span class="lb-spin" />
            <b>{t('Signing you in…')}</b>
            <small>{t('Setting up your account. This takes a few seconds.')}</small>
          </div>
        </div>
      )}

      <div class="legal">
        <p>{t('By continuing you agree to our')} <a href="#/legal/privacy" onClick={(e) => { e.preventDefault(); go('/legal/privacy'); }}>{t('Privacy Policy')}</a>, <a href="#/legal/terms" onClick={(e) => { e.preventDefault(); go('/legal/terms'); }}>{t('Terms of Use')}</a> {t('and')} <a href="#/legal/disclaimer" onClick={(e) => { e.preventDefault(); go('/legal/disclaimer'); }}>{t('Disclaimer')}</a>.</p>
        <p style="color:var(--faint)">{t('For information and entertainment only. Q Spot 4D does not sell tickets or accept bets. 18+')}</p>
      </div>
    </div>
  );
}
