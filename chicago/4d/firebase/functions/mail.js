// -----------------------------------------------------------------------
// mail.js — what 4D Chicago's emails say (T-3850). Pure, so the self-test can read every
// word (chicago/4d/tools/test_mail.mjs). index.js decides who gets them and sends them.
// The same shape as the family albums' and Tracker's mail (kevinrhaas/custom
// memories/firebase/functions, kevinrhaas/tracker.polecat.live firebase/functions).
//
//   inviteEmail({ to, inviter, rights, link })     "Kevin gave you cloud play on 4D Chicago"
//   waitlistEmail({ entry, link })                 "Pat asked for cloud play"   (to the owner)
//   messageEmail({ message, link })                the contact page's message   (to the owner)
//   bugEmail({ report, id, link })                 a bug, a crash, a display reset (to the owner)
//   pageUrl(site, page)                            the page an email's button opens
//   resendBody(mail)                               the Resend API body
//
// Each email is { to, subject, text, html, replyTo? }.
// -----------------------------------------------------------------------

export const FROM = '4D Chicago <noreply@mail.chicago.polecat.live>';
// The project's own inbox: the address the contact page has always named. The owner's
// sign-in address (the rules' OWNER_EMAIL) is never written in the repository.
export const INBOX = 'kevin.haas@polecat.live';

// The pages an email may open, by the site a row came from (bug-report.js § siteOf).
export const SITES = Object.freeze({
  live: 'https://chicago.polecat.live/4d/',
  dev: 'https://dev.chicago.polecat.live/4d/dev/',
});
export const PAGES = Object.freeze({ launch: '', visitors: 'walk/visitors.html' });

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const oneLine = (s, max = 120) => String(s ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const firstName = (name) => String(name || '').trim().split(/\s+/)[0] || '';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const replyTo = (email) => (EMAIL_RE.test(String(email || '').trim()) ? { replyTo: String(email).trim() } : {});

/** The page for this site (`live` unless it says `dev`): the launch page, or the owner's list. */
export function pageUrl(site = 'live', page = 'launch') {
  const base = SITES[site] || SITES.live;
  return new URL(PAGES[page] ?? '', base).href;
}

/**
 * A plain, clean page: one heading, a few lines, an optional table of facts, one button.
 * Works in every mail app (tables and inline styles only).
 */
function page({ heading, lines = [], facts = [], quote = '', button, link, foot }) {
  const p = (t) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:#14202b">${t}</p>`;
  const rows = facts.filter(([, v]) => String(v ?? '').trim()).map(([k, v]) =>
    `<tr><td style="padding:4px 12px 4px 0;font-size:13px;color:#5b6a78;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:4px 0;font-size:14px;color:#14202b;word-break:break-word">${esc(v)}</td></tr>`).join('');
  const said = quote
    ? `<div style="margin:0 0 16px;padding:12px 14px;border-left:3px solid #1f7a8c;background:#f3f7f9;font-size:15px;line-height:1.55;color:#14202b;white-space:pre-wrap">${esc(quote)}</div>`
    : '';
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:24px 12px;background:#e9eef2;font-family:'Hanken Grotesk',-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<div style="max-width:540px;margin:0 auto;background:#ffffff;border:1px solid #cfd9e1;border-radius:14px;padding:28px 24px">
<p style="margin:0 0 18px;font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#1f7a8c">4D Chicago</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#14202b">${esc(heading)}</h1>
${lines.map((l) => p(esc(l))).join('\n')}
${said}
${rows ? `<table role="presentation" style="border-collapse:collapse;margin:0 0 8px">${rows}</table>` : ''}
${link ? `<p style="margin:22px 0"><a href="${esc(link)}" style="display:inline-block;background:#1f7a8c;color:#ffffff;text-decoration:none;padding:12px 22px;border-radius:10px;font-size:16px;font-weight:600">${esc(button)}</a></p>` : ''}
<p style="margin:0;font-size:13px;line-height:1.5;color:#5b6a78">${esc(foot)}</p>
</div></body></html>`;
}

const textOf = ({ heading, lines = [], facts = [], quote = '', link = '', foot = '' }) => [
  heading, '',
  ...lines.flatMap((l) => [l, '']),
  ...(quote ? [quote, ''] : []),
  ...facts.filter(([, v]) => String(v ?? '').trim()).map(([k, v]) => `${k}: ${v}`),
  ...(facts.length ? [''] : []),
  ...(link ? [link, ''] : []),
  foot,
].join('\n');

export function mail({ to, subject, reply, ...body }) {
  return { to, subject, text: textOf(body), html: page(body), ...replyTo(reply) };
}

/**
 * An admin gave someone cloud play (or made them an admin) and ticked "Email them".
 * link signs them straight in when it is fresh, and opens the launch page either way.
 */
export function inviteEmail({ to, inviter = {}, rights = ['cloud'], link }) {
  const who = oneLine(inviter.name) || oneLine(inviter.email) || 'The 4D Chicago team';
  const admin = rights.includes('admin');
  // T-3956: the Mac and PC preview alone (with cloud play, the cloud play words lead).
  const preview = !admin && !rights.includes('cloud') && rights.includes('preview');
  const subject = admin ? `${who} made you an admin of 4D Chicago` : preview ? `${who} let you in to the 4D Chicago preview for Mac and PC` : `${who} gave you cloud play on 4D Chicago`;
  const heading = admin ? 'You can let people in now' : preview ? 'The Mac and PC preview is yours' : 'Cloud play is yours';
  const lines = [
    admin
      ? `${who} made you an admin of 4D Chicago. From the launch page's Admin sheet you can give people cloud play and let them in from the waitlist.`
      : preview
        ? `${who} let you in to the 4D Chicago preview: the town as an app for your Mac or PC, an early build that may have rough edges. Open the launch page and press Download under Mac and PC preview.`
        : `${who} gave you cloud play on 4D Chicago. The town runs on a graphics machine in the cloud and streams to your browser, so it plays smoothly on any computer.`,
    'Tap the button to open 4D Chicago. It signs you in with this email, so there is no password to set up. Next time it opens straight away on this phone or computer.',
  ];
  const foot = `The button signs you in for a few hours. After that it still opens 4D Chicago; sign in there with Google, Microsoft, or ${to}.`;
  return mail({ to, subject, heading, lines, link, button: 'Open 4D Chicago', foot, reply: inviter.email });
}

/** A signed-in player asked for cloud play. To the project's inbox; replies go to them. */
export function waitlistEmail({ entry = {}, link, to = INBOX }) {
  const who = oneLine(entry.name) || oneLine(entry.email, 254) || 'Someone';
  const subject = `${who} asked for cloud play`;
  const lines = [
    `${who}${entry.name ? ` (${oneLine(entry.email, 254)})` : ''} joined the cloud play waitlist.`,
    'Let them in, or remove them, on the launch page: Admin › Waitlist.',
  ];
  const facts = [['Year', oneLine(entry.year, 10)], ['System check', oneLine(entry.check, 80)]];
  const foot = `Reply to this email to write to ${firstName(entry.name) || 'them'}. You get these because you look after 4D Chicago's cloud play.`;
  return mail({ to, subject, heading: subject, lines, facts, link, button: 'Open the launch page', foot, reply: entry.email });
}

/** T-3956: a signed-in player asked for the Mac and PC preview. To the project's inbox; replies go to them. */
export function previewAskEmail({ entry = {}, link, to = INBOX }) {
  const who = oneLine(entry.name) || oneLine(entry.email, 254) || 'Someone';
  const which = ({ mac: 'Mac', pc: 'PC', both: 'Mac and PC' })[entry.platform] || 'Mac and PC';
  const subject = `${who} asked for the ${which} preview`;
  const lines = [
    `${who}${entry.name ? ` (${oneLine(entry.email, 254)})` : ''} joined the preview waitlist for the ${which} app.`,
    'Let them in, or remove them, in the console: Downloads › Preview waitlist.',
  ];
  const facts = [['Wants', which], ['Asked from', oneLine(entry.device, 120)], ['Site', oneLine(entry.site, 10)]];
  const foot = `Reply to this email to write to ${firstName(entry.name) || 'them'}. You get these because you look after 4D Chicago's previews.`;
  return mail({ to, subject, heading: subject, lines, facts, link, button: 'Open the console', foot, reply: entry.email });
}

/** The public site's contact page. To the project's inbox; replies go to the writer. */
export function messageEmail({ message = {}, link, to = INBOX }) {
  const who = oneLine(message.name) || 'Someone';
  const topic = oneLine(message.topic, 60) || 'a message';
  const subject = `4D Chicago — ${topic} — from ${who}`;
  const heading = `${who} wrote about ${topic.toLowerCase()}`;
  const facts = [['From', `${who} <${oneLine(message.email, 200)}>`], ['Page', oneLine(message.page, 200)]];
  const foot = `Reply to this email to answer ${firstName(message.name) || 'them'}. Every message is also kept on the visitors page.`;
  return mail({ to, subject, heading, quote: String(message.message || '').slice(0, 5000), facts, link, button: 'Open the visitors page', foot, reply: message.email });
}

export const BUG_WORD = Object.freeze({ bug: 'Bug report', crash: 'Crash', context: 'Display reset', error: 'Error', machine: 'Cloud machine lost' });

/** A bug report, a crash or a display reset (bug-report.js). To the project's inbox. */
export function bugEmail({ report = {}, link, to = INBOX }) {
  const what = BUG_WORD[report.kind] || 'Report';
  const tag = report.site && report.site !== 'live' ? ` [${oneLine(report.site, 10)}]` : '';
  const from = oneLine(report.email, 254) || 'not signed in';
  const subject = `4D Chicago${tag} — ${what} — ${oneLine(report.year, 10) || 'no year'} — ${from}`;
  const heading = report.kind === 'bug' ? `${from} reported a bug` : `${what} in ${oneLine(report.year, 10) || 'the app'}`;
  const facts = [
    ['From', from], ['Year', oneLine(report.year, 10)], ['Site', oneLine(report.site, 10)],
    ['Place', oneLine(report.place, 200)], ['Device', oneLine(report.device, 160)], ['Graphics', oneLine(report.gpu, 200)],
    ['Build', oneLine(report.build, 80)], ['Spot', oneLine(report.link, 600)],
  ];
  const foot = 'The whole report (screenshot, steps, errors) is on the visitors page.';
  return mail({ to, subject, heading, quote: String(report.comment || '').slice(0, 4000), facts, link, button: 'Open the report', foot, reply: report.email });
}

/** The Resend API body. */
export function resendBody(m, from = FROM) {
  return {
    from,
    to: Array.isArray(m.to) ? m.to : [m.to],
    subject: m.subject,
    text: m.text,
    html: m.html,
    ...(m.replyTo ? { reply_to: m.replyTo } : {}),
  };
}
