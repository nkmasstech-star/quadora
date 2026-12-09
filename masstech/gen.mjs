// Builds the Mass tech website (public/) from the apps' own legal texts. Run: node gen.mjs
import fs from 'fs';
const docs = JSON.parse(fs.readFileSync(new URL('./docs.json', import.meta.url)));
const EMAIL = 'nkmasstech@gmail.com';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const link = (s) => esc(s).replace(/nkmasstech@gmail\.com/g, `<a href="mailto:${EMAIL}">${EMAIL}</a>`);
const APPS = [
  { slug: 'malabar-results', name: 'Malabar Results - NK Guessing', short: 'Malabar Results', icon: 'malabar.png', pkg: 'com.malabar.results', where: 'India',
    blurb: 'Daily results with live updates, NK predictions, 4 digit analysis, monthly charts, voting and a community to share your numbers.',
    updated: '30 November 2026', del: 'Profile → Settings → Delete account',
    feats: [['Live results', 'Results update live every day, with a full verified result after the draw.'], ['NK predictions', 'ABC Board, 3 digit, 4 digit, BC and Power numbers every day.'], ['Analysis', 'Monthly chart, result frequency, repeated numbers and more.'], ['Voting', 'Pick your digits and see what other players chose.'], ['Community', 'Share your numbers, follow players and see who won.'], ['Notifications', 'Results, predictions and wins on your phone.']] },
  { slug: 'q-spot-4d', name: 'Q Spot 4D', short: 'Q Spot 4D', icon: 'qspot.png', pkg: 'com.quadora.app', where: 'India · Singapore · Malaysia · Cambodia',
    blurb: '4D results for Malaysia, Singapore & Cambodia — live results, history, analysis tools, predictions and a player community.',
    updated: '27 November 2026', del: 'Profile → Settings (gear) → Account → Delete my account',
    feats: [['Live 4D results', 'Magnum, Sports Toto, Da Ma Cai, Singapore 4D and GD Lotto.'], ['History', 'Past draws for every game.'], ['Analysis', 'Straight charts, frequency and number tools.'], ['Predictions', 'Daily number suggestions for each game.'], ['Community', 'Post picks, follow players, groups and challenges.'], ['Lucky games', 'Lucky number games and a daily voting poll.']] },
];
const KEY = { 'malabar-results': 'malabar', 'q-spot-4d': 'qspot' };
const norm = (d) => Array.isArray(d) ? { title: d[0], body: d[1] } : d;
const head = (title, desc, depth) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/style.css"><script src="/theme.js"></script></head><body>
<header class="nav"><div class="wrap"><a class="brand" href="/"><span class="mk">M</span>MASS TECH</a><nav class="links"><a href="/#apps" class="hide">Apps</a><a href="/#about" class="hide">About</a><a href="/#contact">Contact</a><button class="tt" data-tt onclick="mtToggle()">🌙 Dark</button></nav></div></header>`;
const foot = `<footer class="foot"><div class="wrap"><span>© 2026 Mass tech · India</span><span><a href="/malabar-results/privacy.html">Malabar Results</a><a href="/q-spot-4d/privacy.html">Q Spot 4D</a><a href="mailto:${EMAIL}">${EMAIL}</a></span></div></footer></body></html>`;
const play = (a) => `https://play.google.com/store/apps/details?id=${a.pkg}`;
const out = (p, s) => { fs.mkdirSync('public/' + p.split('/').slice(0, -1).join('/'), { recursive: true }); fs.writeFileSync('public/' + p, s); };

// home
out('index.html', head('Mass tech – Apps for results, analysis & predictions', 'Mass tech builds simple mobile apps: Malabar Results - NK Guessing and Q Spot 4D.') + `
<section class="hero"><div class="wrap"><div class="eyebrow">MASS TECH · APP STUDIO</div><h1>Simple, fast apps for results, analysis &amp; predictions</h1><p>We build easy-to-use mobile apps that bring daily results, history and smart analysis to your phone.</p><a class="btn" href="#apps">See our apps ↓</a></div></section>
<section class="sec" id="apps"><div class="wrap"><h2>Our apps</h2><div class="grid">${APPS.map((a) => `
<div class="card"><a href="/${a.slug}/"><img class="ic" src="/img/${a.icon}" alt="${esc(a.short)} icon"></a><h3><a href="/${a.slug}/" style="color:inherit;text-decoration:none">${esc(a.name)}</a></h3><p>${esc(a.blurb)}</p><span class="tag">${esc(a.where)}</span>
<div class="chips"><a href="/${a.slug}/privacy.html">Privacy Policy</a><a href="/${a.slug}/terms.html">Terms</a><a href="/${a.slug}/disclaimer.html">Disclaimer</a><a href="/${a.slug}/delete-account.html">Delete account</a></div>
<a class="btn" href="${play(a)}" target="_blank" rel="noopener">Get it on Google Play</a></div>`).join('')}</div></div></section>
<section class="sec" style="padding-top:0"><div class="wrap two"><div class="card" id="about"><h3 style="margin-top:0">About Mass tech</h3><p>Mass tech is an independent app publisher from India. Our apps show public results, statistics and analysis for information and entertainment only. We do not sell tickets, take bets or handle money.</p></div>
<div class="card" id="contact"><h3 style="margin-top:0">Contact</h3><p>📧 <a href="mailto:${EMAIL}">${EMAIL}</a><br>For support, privacy questions or data removal requests. We reply within 2–3 working days.</p></div></div></section>` + foot);

for (const a of APPS) {
  const D = docs[KEY[a.slug]];
  const pages = [['', 'Overview'], ['privacy.html', 'Privacy Policy'], ['terms.html', 'Terms'], ['disclaimer.html', 'Disclaimer'], ['delete-account.html', 'Delete account']];
  const top = (cur) => `<section class="apphead"><div class="wrap"><img src="/img/${a.icon}" alt=""><div><h1>${esc(a.name)}</h1><p>by Mass tech · Android · ${esc(a.where)}</p></div></div></section>
<div class="wrap"><nav class="tabs">${pages.map(([f, l]) => `<a href="/${a.slug}/${f}"${f === cur ? ' class="on"' : ''}>${l}</a>`).join('')}</nav>`;
  const end = `<a class="mail" href="mailto:${EMAIL}">Questions? ${EMAIL}</a></div>` + foot;
  out(`${a.slug}/index.html`, head(a.name + ' – Mass tech', a.blurb) + top('') + `<div class="doc"><h2>About the app</h2><div class="d">${esc(a.blurb)}</div>
<div class="feat">${a.feats.map(([h, p]) => `<div><b>${esc(h)}</b>${esc(p)}</div>`).join('')}</div>
<p style="margin-top:22px"><a class="btn" href="${play(a)}" target="_blank" rel="noopener">Get it on Google Play</a></p>
<p style="color:var(--muted);font-size:14px;margin-top:16px">For information and entertainment only. The app does not sell tickets, accept bets, handle money or pay prizes. 18+ only.</p></div>` + end);
  for (const k of ['privacy', 'terms', 'disclaimer']) {
    const d = norm(D[k]);
    out(`${a.slug}/${k}.html`, head(`${a.short} – ${d.title}`, `${d.title} of ${a.name} by Mass tech.`) + top(k + '.html') +
      `<article class="doc"><h2>${esc(d.title)}</h2><div class="d">Last updated: ${a.updated}</div>${d.body.map(([h, p]) => `<h3>${esc(h)}</h3><p>${link(p)}</p>`).join('')}</article>` + end);
  }
  out(`${a.slug}/delete-account.html`, head(`${a.short} – Delete your account`, `How to delete your ${a.name} account and data.`) + top('delete-account.html') + `<article class="doc"><h2>Delete your account</h2><div class="d">Last updated: 9 December 2026</div>
<p>${esc(a.name)} (by Mass tech) lets you delete your account and its data at any time.</p>
<h3>Delete inside the app</h3><ol><li>Open ${esc(a.short)} and sign in with the Google account you used.</li><li>Go to <b>${esc(a.del)}</b>.</li><li>Confirm. Your account is deleted straight away.</li></ol>
<h3>Delete by email</h3><p>If you no longer have the app, email <a href="mailto:${EMAIL}?subject=Delete my ${encodeURIComponent(a.short)} account">${EMAIL}</a> from the Google address you signed in with, with the subject “Delete my ${esc(a.short)} account”. We delete it within 7 days and reply when done.</p>
<h3>What is deleted</h3><p>Your profile (name, sticker or photo), your posts and captions, comments, likes, follows, group memberships, poll votes and your notification token. Numbers saved only on your phone are removed when you uninstall the app or clear its data.</p>
<h3>What may be kept</h3><p>Nothing linked to your account is kept after deletion, except safety reports for a limited time where needed to protect the community. Poll totals stay only as anonymous counts.</p></article>` + end);
}
// 404
out('404.html', head('Page not found – Mass tech', '') + `<section class="hero"><div class="wrap"><h1>Page not found</h1><p>This page does not exist.</p><a class="btn" href="/">Go to Mass tech home</a></div></section>` + foot);
console.log('built');
