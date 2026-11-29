#!/usr/bin/env node
/**
 * herdr voice - public site generator (zero dependencies).
 *
 * Reads ./site.config.json and writes the static pages served from /docs:
 *   docs/index.html    opt-in / registration instructions
 *   docs/privacy.html  privacy policy
 *   docs/terms.html    terms of service
 *   docs/.nojekyll     disables Jekyll processing on GitHub Pages
 *
 * Usage:  node build.mjs
 * Then commit docs/ and push. Serving needs no build step.
 *
 * The phone number, brand, contact address and effective date live ONLY in
 * site.config.json. Do not edit docs/*.html by hand; edit the config and
 * re-run this script.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const OUT = join(ROOT, 'docs');
const CONFIG = join(ROOT, 'site.config.json');

const fail = (msg) => {
  console.error(`\n  error: ${msg}\n`);
  process.exit(1);
};

// ---------------------------------------------------------------- config ----
let cfg;
try {
  cfg = JSON.parse(readFileSync(CONFIG, 'utf8'));
} catch (err) {
  fail(`cannot read ${CONFIG}: ${err.message}`);
}

const requiredStrings = [
  'brand',
  'serviceName',
  'phone',
  'contactEmail',
  'effectiveDate',
  'operator',
  'serviceDescription',
  'siteUrl',
];
for (const key of requiredStrings) {
  if (typeof cfg[key] !== 'string' || cfg[key].trim() === '') {
    fail(`site.config.json is missing the string field "${key}"`);
  }
}
for (const key of ['maxMessagesPerDay', 'retentionDays', 'logRetentionDays']) {
  if (typeof cfg[key] !== 'number' || !Number.isFinite(cfg[key])) {
    fail(`site.config.json is missing the number field "${key}"`);
  }
}

const digits = cfg.phone.replace(/\D/g, '');
if (digits.length < 10 || digits.length > 15) {
  fail(
    `site.config.json "phone" must contain 10-15 digits (E.164 compatible). Got: ${JSON.stringify(cfg.phone)}`,
  );
}
const telHref = `+${digits}`;

const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(cfg.effectiveDate);
if (!isoDate) fail('site.config.json "effectiveDate" must look like 2026-11-28');
const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];
const effLabel = `${MONTHS[Number(isoDate[2]) - 1]} ${Number(isoDate[3])}, ${isoDate[1]}`;

if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cfg.contactEmail)) {
  fail('site.config.json "contactEmail" does not look like an email address');
}

// Escaping is the safety net for anything interpolated into HTML.
const esc = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const C = {
  brand: esc(cfg.brand),
  brandRaw: cfg.brand,
  serviceName: esc(cfg.serviceName),
  sender: esc(cfg.senderName),
  phone: esc(cfg.phone),
  telHref: esc(telHref),
  email: esc(cfg.contactEmail),
  emailRaw: cfg.contactEmail,
  eff: esc(effLabel),
  operator: esc(cfg.operator),
  operatorName: esc(cfg.operatorName),
  description: esc(cfg.serviceDescription),
  maxPerDay: String(cfg.maxMessagesPerDay),
  retention: String(cfg.retentionDays),
  logRetention: String(cfg.logRetentionDays),
  siteUrl: esc(cfg.siteUrl),
};

// Required literals that carriers / reviewers look for. Checked after writing.
const OPT_IN_SENTENCE = `Text START to ${C.phone}`;
const NO_SHARE_1 =
  'We do not share your SMS opt-in data with third parties or affiliates for marketing or promotional purposes.';
const NO_SHARE_2 =
  'No mobile information will be shared with third parties or affiliates for marketing or promotional purposes.';
const NO_SELL_SHARE =
  'We do not sell or share your SMS opt-in data or personal information with third parties for marketing purposes.';
const HELP_STOP = 'Text HELP for help. Text STOP to cancel.';
const RATES = 'Message and data rates may apply.';
const FREQUENCY = 'Message frequency varies.';
const CARRIER =
  'Carriers are not liable for delayed or undelivered messages.';
// 登録はダブルオプトイン（START -> Y の確認）。実際に送る文面と同じものを載せる。
const ENROLL_PROMPT_JA =
  `${C.sender}: 確認のため「Y」と返信してください。配信頻度は変動し、通信料がかかる場合があります。STOPで停止、HELPでヘルプ。`;
const ENROLL_DONE_JA =
  `${C.sender}: 登録が完了しました。HELPでヘルプ、STOPで停止。配信頻度は変動し、通信料がかかる場合があります。`;
const ENROLL_PROMPT_EN =
  `${C.sender}: Reply Y to confirm ${C.brand} Agent messages. Msg frequency varies; msg & data rates may apply. Reply STOP to cancel, HELP for help.`;
const ENROLL_DONE_EN =
  `${C.sender}: You're enrolled. Text HELP for help, STOP to cancel. Msg frequency varies; msg & data rates may apply.`;

// ------------------------------------------------------------------- css ----
const CSS = String.raw`
:root{
  --fg:#171b22;--muted:#525c6b;--line:#d5dbe4;--bg:#ffffff;--wash:#f4f6f9;
  --accent:#1949c9;--accent-ink:#12379b;--ok:#0b6641;--warn:#8a4b00;
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%;text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--fg);
  font:16px/1.65 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,"Helvetica Neue",Arial,"Hiragino Sans","Noto Sans JP",sans-serif}
a{color:var(--accent);text-underline-offset:2px}
a:hover{color:var(--accent-ink)}
:focus-visible{outline:3px solid var(--accent);outline-offset:2px;border-radius:3px}
.wrap{max-width:780px;margin:0 auto;padding:0 22px}
header.site{border-bottom:1px solid var(--line);background:var(--wash)}
header.site .wrap{display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;justify-content:space-between;padding-top:14px;padding-bottom:14px}
.brandline{font-weight:700;letter-spacing:-.01em;text-decoration:none;color:var(--fg)}
.brandline span{color:var(--muted);font-weight:500}
nav.site{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:14px}
nav.site a{text-decoration:none;padding:3px 0;border-bottom:2px solid transparent}
nav.site a[aria-current="page"]{color:var(--fg);border-bottom-color:var(--accent);font-weight:600}
main{padding:34px 0 8px}
h1{font-size:1.9rem;line-height:1.25;letter-spacing:-.02em;margin:0 0 12px}
h2{font-size:1.18rem;line-height:1.35;margin:34px 0 10px;padding-top:6px;border-top:1px solid var(--line)}
h2:first-of-type{border-top:0;padding-top:0}
h3{font-size:1rem;margin:20px 0 6px}
p{margin:0 0 12px}
ul,ol{margin:0 0 14px;padding-left:1.35em}
li{margin:0 0 7px}
strong{font-weight:700}
small,.small{font-size:.875rem}
.lede{font-size:1.06rem;color:var(--muted);max-width:60ch}
.hero{display:block;margin:6px 0 10px;padding:20px 22px;border:2px solid var(--fg);border-radius:12px;
  font-size:clamp(1.45rem,5.4vw,2.3rem);line-height:1.2;letter-spacing:-.02em;font-weight:800}
.hero .nb{white-space:nowrap}
.hero .k{display:block;font-size:.72rem;letter-spacing:.12em;text-transform:uppercase;font-weight:700;color:var(--muted);margin-bottom:6px}
.callout{border:2px solid var(--ok);border-left-width:8px;border-radius:8px;background:#f2faf6;padding:14px 18px;margin:14px 0}
.callout p{margin:0 0 10px}
.callout p:last-child{margin-bottom:0}
.note{border:1px solid var(--line);border-left:6px solid var(--warn);background:var(--wash);border-radius:8px;padding:12px 16px;color:var(--fg)}
dl.facts{margin:10px 0 18px;border:1px solid var(--line);border-radius:10px;overflow:hidden}
dl.facts>div{display:grid;grid-template-columns:200px 1fr;border-top:1px solid var(--line)}
dl.facts>div:first-child{border-top:0}
dl.facts dt{padding:10px 14px;background:var(--wash);font-weight:650;font-size:.9rem;color:var(--fg)}
dl.facts dd{padding:10px 14px;margin:0}
dl.facts dd a{word-break:break-word}
.split{display:grid;grid-template-columns:330px minmax(0,1fr);gap:28px;align-items:start;margin:18px 0 4px}
.split>*{min-width:0}
@media (max-width:700px){
  .split{grid-template-columns:1fr}
  dl.facts>div{grid-template-columns:1fr}
  dl.facts dt{padding-bottom:2px}
  dl.facts dd{padding-top:0}
  h1{font-size:1.55rem}
  .wrap{padding:0 18px}
  main{padding-top:26px}
  .phone{max-width:100%;margin:0 auto}
}
.phone{max-width:360px;margin:0}
.phone{border:1px solid var(--line);border-radius:18px;background:var(--wash);padding:12px;box-shadow:0 1px 0 var(--line)}
.phone-top{display:flex;align-items:center;justify-content:space-between;font-size:.78rem;color:var(--muted);padding:2px 6px 8px}
.phone-to{font-size:.78rem;color:var(--muted);padding:0 6px 8px;border-bottom:1px solid var(--line)}
.phone-body{display:flex;flex-direction:column;gap:8px;padding:12px 4px 6px}
.bubble{max-width:88%;padding:9px 13px;border-radius:16px;font-size:.92rem;line-height:1.45}
.bubble.out{align-self:flex-end;background:#1e66f5;color:#fff;border-bottom-right-radius:5px}
.bubble.in{align-self:flex-start;background:#fff;border:1px solid var(--line);border-bottom-left-radius:5px}
.bubble .who{display:block;font-size:.7rem;letter-spacing:.04em;text-transform:uppercase;opacity:.8;margin-bottom:2px}
.phone-input{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:10px;padding:8px 12px;border:1px solid var(--line);border-radius:20px;background:#fff;font-size:.85rem;color:var(--muted)}
.phone-input .send{color:var(--accent);font-weight:650}
.tag{display:inline-block;font-size:.72rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:2px 9px}
ol.steps{counter-reset:step;list-style:none;padding-left:0}
ol.steps>li{counter-increment:step;position:relative;padding-left:42px;margin-bottom:14px}
ol.steps>li::before{content:counter(step);position:absolute;left:0;top:0;width:28px;height:28px;border-radius:50%;background:var(--fg);color:#fff;font-size:.85rem;font-weight:700;display:flex;align-items:center;justify-content:center}
footer.site{border-top:1px solid var(--line);background:var(--wash);margin-top:44px;padding:22px 0 34px;color:var(--muted);font-size:.88rem}
footer.site nav{display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:10px;font-size:.9rem}
footer.site p{margin:0 0 6px}
`.trim();

// ---------------------------------------------------------------- layout ----
const NAV = [
  { file: 'index.html', label: 'Register (START)' },
  { file: 'privacy.html', label: 'Privacy Policy' },
  { file: 'terms.html', label: 'Terms of Service' },
];

const navHtml = (current, cls) =>
  `<nav class="${cls}" aria-label="${cls === 'site' ? 'Primary' : 'Footer'}">` +
  NAV.map(
    (item) =>
      `<a href="./${item.file}"${item.file === current ? ' aria-current="page"' : ''}>${item.label}</a>`,
  ).join('') +
  '</nav>';

const page = ({ title, description, current, body }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<meta name="description" content="${description}">
<meta name="color-scheme" content="light">
<style>
${CSS}
</style>
</head>
<body>
<header class="site">
<div class="wrap">
<a class="brandline" href="./index.html">${C.brand} <span>SMS program pages</span></a>
${navHtml(current, 'site')}
</div>
</header>
<main class="wrap">
${body}
</main>
<footer class="site">
<div class="wrap">
${navHtml(current, 'footer')}
<p><strong>${C.brand}</strong> &middot; SMS program number <a href="tel:${C.telHref}">${C.phone}</a> &middot; <a href="mailto:${C.email}">${C.email}</a></p>
<p>Effective date: ${C.eff}. These pages are public and require no login.</p>
</div>
</footer>
</body>
</html>
`;

// ---------------------------------------------------------------- index -----
const indexBody = `
<h1>Register for ${C.brand} text messages</h1>
<div class="hero"><span class="k">Step 1 of 2</span>Text START to <span class="nb">${C.phone}</span></div>
<p class="lede">${OPT_IN_SENTENCE} from your own phone, and we reply with a confirmation. <strong>Reply Y</strong> and you are enrolled. No form, no account, no app to install. Messages are in English by default; text <strong>JA</strong> any time to switch to Japanese.</p>
<p class="note"><strong>This program is for the operator's own phone. Other numbers will not be enrolled.</strong></p>

<h2>Program at a glance</h2>
<dl class="facts">
<div><dt>Program name</dt><dd>${C.brand}</dd></div>
<div><dt>Program number</dt><dd><a href="tel:${C.telHref}">${C.phone}</a></dd></div>
<div><dt>To register</dt><dd>Text <strong>START</strong> to ${C.phone}, then reply <strong>Y</strong></dd></div>
<div><dt>To stop</dt><dd>Text <strong>STOP</strong></dd></div>
<div><dt>To get help</dt><dd>Text <strong>HELP</strong></dd></div>
<div><dt>Message frequency</dt><dd>Varies; up to about ${C.maxPerDay} messages per day</dd></div>
<div><dt>Cost</dt><dd>Message and data rates may apply</dd></div>
<div><dt>Language</dt><dd>English by default; Japanese available (text <strong>JA</strong>)</dd></div>
<div><dt>Privacy and terms</dt><dd><a href="./privacy.html">Privacy Policy</a> &middot; <a href="./terms.html">Terms of Service</a></dd></div>
</dl>

<h2>What ${C.brand} is</h2>
<p>${C.description}</p>
<p>Satoshiya is operated by ${C.operatorName} as a personal project. It exists so the operator can check on and steer agents that run on a computer at home without opening a laptop. You text a request; the assistant replies with the result, or with a short question when it needs a decision.</p>

<h2>What the first exchange looks like</h2>
<div class="split">
<div class="phone" role="img" aria-label="An SMS conversation on a phone: the user sends START to ${C.phone}, receives a request to confirm, replies Y, and is enrolled.">
<div class="phone-top"><span>Messages</span><span>Today</span></div>
<div class="phone-to">To: ${C.phone}</div>
<div class="phone-body">
<div class="bubble out"><span class="who">You</span>START</div>
<div class="bubble in">${ENROLL_PROMPT_EN}</div>
<div class="bubble out"><span class="who">You</span>Y</div>
<div class="bubble in">${ENROLL_DONE_EN}</div>
</div>
<div class="phone-input"><span>Text Message</span><span class="send">Send</span></div>
</div>
<div>
<p>You type <strong>START</strong> in the phone's own SMS app, to ${C.phone} - the same way you text any other contact. Nothing to install and no link to open.</p>
<p class="note">The exchange above is in English, the default language. In Japanese it reads: <em>${ENROLL_PROMPT_JA}</em> then <em>${ENROLL_DONE_JA}</em></p>
<p>Those two replies are the only messages you get until you send something else. If you never reply <strong>Y</strong>, nothing else is sent to your number. After you are enrolled, you get:</p>
<ul>
<li>Replies to the messages you send - results, short status summaries, and confirmations.</li>
<li>Occasional completion notices for a task you started earlier, so you do not have to keep asking.</li>
<li>Answers to HELP, and a single confirmation when you send STOP.</li>
</ul>
<p>There are no marketing or promotional messages. Messages are conversational replies, not a broadcast list.</p>
</div>
</div>

<h2>Why you have to text START first</h2>
<p>US carriers require every SMS program to have a recorded opt-in. For this program that record is the keyword exchange itself: you text <strong>START</strong> to ${C.phone}, we reply asking you to confirm, and your <strong>Y</strong> reply is the confirmation we keep. A number that sends START but never confirms is not enrolled.</p>
<p>Nothing is added on your behalf. The operator cannot subscribe your phone number from a web form, and your number is not placed in the program until your own phone sends the keyword. That is why registration is done by text message rather than a signup page.</p>
<p>If a number has never sent START, it receives no messages from ${C.brand}. You can leave at any time with STOP, and rejoin later with START.</p>

<h2>Message frequency</h2>
<p>${FREQUENCY} You receive a message when you text in, plus at most a few notices about work you started. In practice this is well under ${C.maxPerDay} messages per day; the program is capped at about ${C.maxPerDay} messages per day per phone number.</p>

<h2>Cost</h2>
<p>${RATES} ${C.brand} itself is free to use. Your mobile carrier charges for each message according to your own plan.</p>

<h2>Help and cancellation</h2>
<p><strong>${HELP_STOP}</strong></p>
<ul>
<li><strong>HELP</strong> returns a short reply with the program name, the number, and the contact address ${C.email}.</li>
<li><strong>STOP</strong> ends the program: you get one confirmation, then no further messages. Text <strong>START</strong> again whenever you want to rejoin.</li>
</ul>

<h2>Privacy and terms</h2>
<p>Read the <a href="./privacy.html">Privacy Policy</a> and the <a href="./terms.html">Terms of Service</a> before you register. In short: your number and messages are used only to run the assistant, and your SMS opt-in data is never shared with third parties or affiliates for marketing or promotional purposes.</p>
<p class="note">${CARRIER}</p>
`;

// -------------------------------------------------------------- privacy -----
const privacyBody = `
<h1>Privacy Policy</h1>
<p class="lede">How ${C.brand} handles your phone number, your messages, and your SMS consent records. Effective date: ${C.eff}.</p>

<h2>1. Who we are and what this policy covers</h2>
<p>This policy covers the ${C.serviceName} SMS program (brand and program name: <strong>${C.brand}</strong>, program number ${C.phone}). ${C.description}</p>
<p>${C.operator}</p>
<p>Messages begin with <strong>"${C.sender}:"</strong>.</p>
<p>This policy applies to the SMS messages exchanged with ${C.phone} and to the public pages that describe the program. It does not cover any other service you use.</p>

<h2>2. Program details</h2>
<dl class="facts">
<div><dt>Brand / program name</dt><dd>${C.brand}</dd></div>
<div><dt>Operated by</dt><dd>${C.operatorName}</dd></div>
<div><dt>Program number</dt><dd>${C.phone}</dd></div>
<div><dt>Message prefix</dt><dd>${C.sender}:</dd></div>
<div><dt>Who can enroll</dt><dd>The operator's own phone number</dd></div>
<div><dt>How you opt in</dt><dd>Text START to ${C.phone}, then reply Y to confirm</dd></div>
<div><dt>How you opt out</dt><dd>Text STOP</dd></div>
<div><dt>How you get help</dt><dd>Text HELP</dd></div>
<div><dt>Message frequency</dt><dd>Varies; up to about ${C.maxPerDay} messages per day</dd></div>
<div><dt>Cost</dt><dd>Message and data rates may apply</dd></div>
<div><dt>Privacy contact</dt><dd><a href="mailto:${C.email}">${C.email}</a></dd></div>
<div><dt>Effective date</dt><dd>${C.eff}</dd></div>
</dl>

<h2>3. Information we collect</h2>
<p>We collect only what the program needs to work:</p>
<ul>
<li><strong>Your mobile phone number.</strong> The number that sends a keyword or message to ${C.phone}, received from the carrier with each message.</li>
<li><strong>Message content and metadata.</strong> The text of the messages you send and the text of the automatic replies we send, together with metadata such as when a message was sent or received, the direction of the message, and its delivery status.</li>
<li><strong>Opt-in and opt-out records.</strong> The keywords you sent (for example START, Y, STOP, or HELP), the date and time, and the number it came from. We keep these as the record of your consent and to honor your choices.</li>
<li><strong>Call metadata, if you use the voice feature.</strong> If you call ${C.phone}, we receive call metadata such as the time of the call, its duration, its direction, and the calling number. Call audio is not recorded unless we say so at the time of the call.</li>
<li><strong>Technical logs.</strong> Error and request records created while handling a message (for example a request identifier, a timestamp, and an error code), used to keep the service running.</li>
</ul>
<p>We do not collect your name, address, contacts, photos, or location, and we do not use advertising identifiers or analytics cookies on these pages.</p>

<h2>4. How we use the information</h2>
<ul>
<li><strong>Replying and acting.</strong> To generate and send a reply to your message, and to carry out the action you asked for (for example reading the status of an agent on the operator's home computer).</li>
<li><strong>Keeping conversation state.</strong> So that a short follow-up such as "2" or "yes" refers to the previous exchange.</li>
<li><strong>Troubleshooting.</strong> To find and fix failures, including undelivered messages and errors in the assistant.</li>
<li><strong>Preventing abuse.</strong> To reject messages that do not belong to the program, enforce rate and message limits, and keep the service available.</li>
</ul>
<p>We do not use your information for advertising or profiling, and we do not sell it. We do not send marketing or promotional messages.</p>

<h2>5. Sharing - your SMS opt-in data is not shared for marketing</h2>
<div class="callout">
<p>${NO_SHARE_1}</p>
<p>${NO_SHARE_2}</p>
<p>${NO_SELL_SHARE}</p>
</div>
<p>Concretely: the fact that you opted in, your mobile number, and the content of your messages are used to operate this program only. They are not sold, rented, or traded, and they are not handed to affiliates or partners for their own marketing. No mobile information is shared with third parties or affiliates for marketing or promotional purposes, and no mobile information is shared with third parties for their own purposes at all.</p>

<h3>Service providers who process messages for us</h3>
<p>To reach the phone network we use messaging providers, currently <strong>Twilio</strong>, together with the mobile carriers that deliver the messages. These providers process your phone number, the message content, and delivery metadata on our behalf and only to provide messaging: receiving your message, routing it to us, and delivering our reply. They act as processors, not as owners of the data. They do not use your SMS opt-in data for their own marketing, and they are bound by their own privacy and data protection terms.</p>

<h3>Legal requirements</h3>
<p>We may disclose information if we are required to by law, subpoena, or a similar legal process, or if disclosure is necessary to protect the rights, property, or safety of the operator, a user, or the public.</p>

<h3>What we never do</h3>
<p>We do not sell your personal information. We do not share your mobile number or SMS consent with lead generators, data brokers, or advertising networks. We do not send your number to another SMS program.</p>

<h2>6. How long we keep information</h2>
<ul>
<li><strong>Conversation content</strong> (messages and replies): up to ${C.retention} days, so that follow-up messages can refer to earlier ones, then deleted.</li>
<li><strong>Opt-in and opt-out records:</strong> kept while your number is in the program, and for ${C.retention} days after you leave it, so the consent record can still be shown if it is questioned.</li>
<li><strong>Technical logs:</strong> up to ${C.logRetention} days.</li>
</ul>
<p>When you text STOP, the conversation content is no longer used for replies and is deleted on the same schedule. If you ask us to delete your data, we delete it sooner (see section 9).</p>

<h2>7. How we protect information</h2>
<p>Messages travel to us over HTTPS, and requests from the messaging provider are verified with the provider's request signature before they are processed, so a message that does not come from the provider is rejected. Only the account owner (the sole recipient) can view messages. Stored messages sit on a computer the operator controls, and access is limited to the operator's own devices and accounts. No method of transmission or storage is completely secure, so we cannot promise absolute security, but the amount of data held is deliberately small: one phone number, message text, and delivery records.</p>

<h2>8. Children</h2>
<p>The program is intended for adults and is not directed to children under 13. We do not knowingly collect information from anyone under 13. Because the program is operated for a single phone number, a child's number is only involved if the owner registers it. If you believe a child's number is in the program, text STOP from that number or email <a href="mailto:${C.email}">${C.email}</a> and it will be removed.</p>

<h2>9. Your choices and rights</h2>
<ul>
<li><strong>Stop messages:</strong> text STOP at any time. You receive one confirmation and then nothing further until you text START again.</li>
<li><strong>Get help:</strong> text HELP, or email <a href="mailto:${C.email}">${C.email}</a>.</li>
<li><strong>Ask what we hold, or ask us to delete it:</strong> email <a href="mailto:${C.email}">${C.email}</a> from any address, mentioning the phone number in the program. We respond within 30 days. Deleting your data also ends the program for that number until you text START again.</li>
<li><strong>Rejoin:</strong> text START to ${C.phone}.</li>
</ul>

<h2>10. Changes to this policy</h2>
<p>We may update this policy when the service changes or when the law or carrier rules require it. The current version is always at this page, with the effective date shown at the top. If a change materially affects how we handle your information, we will note it on this page and, where appropriate, send a short SMS notice before the change takes effect. Continuing to use the program after the effective date means you accept the updated policy.</p>

<h2>11. Contact</h2>
<p>Questions about this policy or about your data: <a href="mailto:${C.email}">${C.email}</a>. Email is the fastest way to reach the operator, and it is the address used for privacy requests and for HELP replies.</p>

<h2>12. Effective date</h2>
<p>This policy is effective ${C.eff} and replaces any earlier version.</p>
`;

// ---------------------------------------------------------------- terms -----
const termsBody = `
<h1>Terms of Service</h1>
<p class="lede">The rules for using the ${C.brand} SMS assistant. Effective date: ${C.eff}.</p>

<h2>1. The service</h2>
<p>${C.description}</p>
<p>The service is a personal assistant reachable by text message at ${C.phone}. You send a message; an automated system interprets it, may act on the operator's home computer, and sends a reply. Replies are automated and are sent without a person reviewing each reply first; afterwards, only the account owner (the sole recipient) can view messages.</p>
<p>${C.operator}</p>
<p>The service is provided for convenience and may be changed, limited, or stopped at any time. It is not an emergency service and must not be relied on for urgent or safety-critical matters.</p>

<h2>2. Opting in</h2>
<p>You join the program in two steps:</p>
<ol>
<li>You text <strong>START</strong> to ${C.phone} from your own mobile phone. We reply asking you to confirm.</li>
<li>You reply <strong>Y</strong>. That confirmation, sent from your number, is your consent to receive replies from ${C.brand}.</li>
</ol>
<p>After step 1 we send this confirmation: <em>${ENROLL_PROMPT_EN}</em></p>
<p>After your Y reply, we send one final confirmation: <em>${ENROLL_DONE_EN}</em> Enrollment is complete when that message is sent. Messages are in English by default; text <strong>JA</strong> to switch the program to Japanese (<strong>EN</strong> switches back).</p>
<p>If you send START but do not reply Y, you are not enrolled and nothing further is sent. You can restart at any time by texting START again. Consent is not a condition of any purchase: the service is free, and nothing is being sold. Messages begin with <strong>"${C.sender}:"</strong>.</p>
<p>The program is for the operator's own phone. If another number texts START, it is not enrolled, and nothing further is sent to it.</p>
<p>By opting in you agree to these Terms of Service and to the <a href="./privacy.html">Privacy Policy</a>. If you do not agree, do not text START, or text STOP to leave.</p>

<h2>3. Message frequency</h2>
<p>${FREQUENCY} You normally receive one reply per message you send, plus a small number of completion notices, and the program is capped at about ${C.maxPerDay} messages per day per phone number. Messages may arrive at any hour, including outside business hours.</p>

<h2>4. Cost</h2>
<p>${RATES} ${C.brand} does not charge you for the service. Your mobile carrier bills message and data usage according to your own plan, and message counts depend on your plan. Check your plan if you are unsure.</p>

<h2>5. Help and cancellation</h2>
<p><strong>${HELP_STOP}</strong></p>
<p>HELP returns a short reply with the program name, the program number, and the contact address <a href="mailto:${C.email}">${C.email}</a>. STOP ends the program for your number: you receive one confirmation message, and then no further messages unless you text START again. You can rejoin at any time by texting START. Carriers may also let you reply with other standard keywords (for example END, CANCEL, UNSUBSCRIBE, or QUIT), which are treated the same way as STOP.</p>

<h2>6. Privacy</h2>
<p>How your phone number, messages, and consent records are handled is described in the <a href="./privacy.html">Privacy Policy</a>, which forms part of these terms. In short: they are used to run the assistant, they are not sold, and your SMS opt-in data is not shared with third parties or affiliates for marketing or promotional purposes.</p>

<h2>7. Carriers</h2>
<p>${CARRIER} Delivery depends on your carrier and on your device, and messages may be delayed, filtered, or lost. ${C.brand} is not responsible for carrier networks, coverage, or message filtering.</p>

<h2>8. Acceptable use</h2>
<ul>
<li>Use the program from your own phone number, for your own purposes.</li>
<li>Do not send content that is unlawful, abusive, or that you have no right to send.</li>
<li>Do not attempt to overload the service, or to send messages on behalf of another person without their agreement.</li>
<li>Do not rely on the assistant for anything that must be exactly right; check important results yourself.</li>
</ul>
<p>The operator may block a number or pause the program to keep it working, and may set a monthly spending or message cap.</p>

<h2>9. No warranty</h2>
<p>The service is provided "as is" and "as available", without warranties of any kind, whether express or implied, including any implied warranty of merchantability, fitness for a particular purpose, accuracy, and non-infringement. The operator does not warrant that the service will be uninterrupted, timely, secure, or error-free, that messages will be delivered, or that a reply will be correct or complete. Replies are generated automatically and may be wrong, incomplete, or based on stale information.</p>

<h2>10. Limitation of liability</h2>
<p>To the maximum extent permitted by law, the operator is not liable for any indirect, incidental, special, consequential, or punitive damages, or for any loss of data, profit, or goodwill, arising out of or related to your use of the service. Because the service is free, the operator's total liability for any claim relating to the service is limited to the amount you paid for it, which is zero. Some jurisdictions do not allow certain exclusions, in which case those exclusions apply only to the extent permitted.</p>

<h2>11. Changes to these terms</h2>
<p>These terms may be updated when the service, the law, or carrier requirements change. The current version is always at this page with the effective date at the top. If a change materially affects your rights, it will be noted on this page and, where appropriate, sent as a short SMS notice before it takes effect. Continuing to use the program after the effective date means you accept the updated terms. If you do not accept them, text STOP.</p>

<h2>12. Governing law</h2>
<p>These terms are governed by the laws of the United States and of the state in which you reside, without regard to conflict-of-law rules. Any dispute that is not resolved by email will be brought in the courts that have jurisdiction where you reside. If any provision is found unenforceable, the rest remains in effect.</p>

<h2>13. Contact</h2>
<p>Questions about these terms: <a href="mailto:${C.email}">${C.email}</a>. For program help by text, send HELP to ${C.phone}.</p>

<h2>14. Effective date</h2>
<p>These terms are effective ${C.eff} and replace any earlier version.</p>
`;

// ---------------------------------------------------------------- write -----
const pages = [
  {
    file: 'index.html',
    html: page({
      title: `${cfg.brand} - text START to register for SMS`,
      description: `How to join the ${cfg.brand} SMS program: text START to ${cfg.phone}. Frequency, cost, STOP and HELP information, privacy policy, and terms.`,
      current: 'index.html',
      body: indexBody,
    }),
  },
  {
    file: 'privacy.html',
    html: page({
      title: `${cfg.brand} - Privacy Policy`,
      description: `Privacy policy for the ${cfg.brand} SMS program at ${cfg.phone}: what is collected, how it is used, and that SMS opt-in data is never shared for marketing.`,
      current: 'privacy.html',
      body: privacyBody,
    }),
  },
  {
    file: 'terms.html',
    html: page({
      title: `${cfg.brand} - Terms of Service`,
      description: `Terms of service for the ${cfg.brand} SMS program at ${cfg.phone}: message frequency, rates, STOP and HELP keywords, warranties, and governing law.`,
      current: 'terms.html',
      body: termsBody,
    }),
  },
];

mkdirSync(OUT, { recursive: true });
for (const p of pages) {
  writeFileSync(join(OUT, p.file), p.html, 'utf8');
}
// GitHub Pages: serve files as-is, no Jekyll processing.
writeFileSync(join(OUT, '.nojekyll'), '', 'utf8');

// --------------------------------------------------------------- verify ----
const CHECKS = [
  {
    file: 'index.html',
    label: 'opt-in instruction',
    phrases: [OPT_IN_SENTENCE, 'then reply <strong>Y</strong>', '<strong>START</strong>'],
  },
  { file: 'index.html', label: 'double opt-in exchange', phrases: ['Reply Y to confirm', "You're enrolled"] },
  { file: 'index.html', label: 'frequency', phrases: [FREQUENCY] },
  { file: 'index.html', label: 'rates', phrases: [RATES] },
  {
    file: 'index.html',
    label: 'help / stop',
    phrases: [`<strong>${HELP_STOP}</strong>`],
  },
  { file: 'index.html', label: 'carrier disclaimer', phrases: [CARRIER] },
  { file: 'index.html', label: 'policy links', phrases: ['./privacy.html', './terms.html'] },
  {
    file: 'privacy.html',
    label: 'no-share sentence 1',
    phrases: [NO_SHARE_1],
  },
  {
    file: 'privacy.html',
    label: 'no-share sentence 2',
    phrases: [NO_SHARE_2],
  },
  { file: 'privacy.html', label: 'no sell / share (CTIA)', phrases: [NO_SELL_SHARE] },
  {
    file: 'privacy.html',
    label: 'operator name and sender',
    phrases: ['Satoshiya is operated by Satoshi Iwai.', C.sender],
  },
  { file: 'privacy.html', label: 'only the owner can view', phrases: ['Only the account owner (the sole recipient) can view messages.'] },
  { file: 'terms.html', label: 'operator name and sender', phrases: ['Satoshiya is operated by Satoshi Iwai.', C.sender] },
  { file: 'terms.html', label: 'enrollment prompt quoted', phrases: ['Reply Y to confirm Satoshiya Agent messages'] },
  { file: 'terms.html', label: 'enrollment complete message', phrases: ["You're enrolled", 'Enrollment is complete'] },
  { file: 'index.html', label: 'operator name', phrases: [C.operatorName] },
  { file: 'index.html', label: 'two steps', phrases: ['Step 1 of 2', '<strong>Reply Y</strong>'] },
  { file: 'index.html', label: 'english default + JA switch', phrases: ['text <strong>JA</strong>', '登録が完了しました'] },
  { file: 'index.html', label: 'operator-only note', phrases: ["This program is for the operator's own phone. Other numbers will not be enrolled."] },
  { file: 'index.html', label: 'message prefix', phrases: ['Satoshiya Agent:'] },
  { file: 'terms.html', label: 'operator-only note', phrases: ["The program is for the operator's own phone."] },
  { file: 'terms.html', label: 'language switch', phrases: ['text <strong>JA</strong>', 'EN'] },
  { file: 'privacy.html', label: 'brand and number', phrases: [C.brand, C.phone] },
  { file: 'privacy.html', label: 'processor (Twilio)', phrases: ['Twilio'] },
  { file: 'privacy.html', label: 'contact and effective date', phrases: [C.email, C.eff] },
  {
    file: 'terms.html',
    label: 'help / stop (strong)',
    phrases: [`<strong>${HELP_STOP}</strong>`],
  },
  { file: 'terms.html', label: 'frequency', phrases: [FREQUENCY] },
  { file: 'terms.html', label: 'rates', phrases: [RATES] },
  { file: 'terms.html', label: 'carrier disclaimer', phrases: [CARRIER] },
  { file: 'terms.html', label: 'privacy link', phrases: ['./privacy.html'] },
  { file: 'terms.html', label: 'contact', phrases: [C.email] },
  {
    file: 'terms.html',
    label: 'warranty / law',
    phrases: ['as is', 'Governing law'],
  },
];

let failures = 0;
const rows = [];
for (const check of CHECKS) {
  const html = readFileSync(join(OUT, check.file), 'utf8');
  const missing = check.phrases.filter((phrase) => !html.includes(phrase));
  if (missing.length) failures += 1;
  rows.push(
    `${missing.length ? 'FAIL' : 'ok  '}  ${check.file.padEnd(13)} ${check.label}` +
      (missing.length ? `  (missing: ${JSON.stringify(missing)})` : ''),
  );
}

// No external assets: no CDN, no web fonts, no absolute URLs in the pages.
for (const p of pages) {
  const html = readFileSync(join(OUT, p.file), 'utf8');
  const external = html.match(/https?:\/\//g);
  if (external) {
    failures += 1;
    rows.push(`FAIL  ${p.file.padEnd(13)} external URL found (${external.length})`);
  } else {
    rows.push(`ok    ${p.file.padEnd(13)} no external URLs / CDN`);
  }
  if (!html.includes('name="viewport"')) {
    failures += 1;
    rows.push(`FAIL  ${p.file.padEnd(13)} missing viewport meta`);
  }
  for (const other of NAV) {
    if (!html.includes(`./${other.file}`)) {
      failures += 1;
      rows.push(`FAIL  ${p.file.padEnd(13)} missing nav link to ${other.file}`);
    }
  }
}

for (const p of pages) {
  rows.push(`built ${join('docs', p.file)} (${readFileSync(join(OUT, p.file), 'utf8').length} bytes)`);
}
rows.push('built docs/.nojekyll');

console.log('');
console.log(`  herdr voice site - ${C.brandRaw} / ${cfg.phone} / ${effLabel}`);
console.log('');
for (const row of rows) console.log(`  ${row}`);
console.log('');

if (failures) {
  console.error(`  ${failures} check(s) failed. Fix site.config.json or build.mjs, then rebuild.\n`);
  process.exit(1);
}
console.log('  all checks passed. Commit docs/ and push to publish.\n');
