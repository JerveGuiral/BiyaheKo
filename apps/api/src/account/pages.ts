import type { AppConfig } from '../config.js';

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function page(title: string, body: string): string {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} – BiyaheKo</title>
<style>:root{color-scheme:light dark}body{font:17px/1.6 system-ui,sans-serif;max-width:40rem;margin:0 auto;padding:1.5rem}h1{line-height:1.25}h2{margin-top:2rem;font-size:1.2rem}label{display:block;font-weight:600;margin:1rem 0 .25rem}input{font:inherit;padding:.75rem;width:100%;box-sizing:border-box}button{font:inherit;font-weight:700;margin-top:1rem;padding:.85rem 1.25rem;border:0;border-radius:.75rem;background:#b3261e;color:#fff}.error{border-left:4px solid #b3261e;padding-left:.75rem}</style></head><body>${body}</body></html>`;
}

const contact = (c: AppConfig) => (c.contactEmail ? `<a href="mailto:${esc(c.contactEmail)}">${esc(c.contactEmail)}</a>` : 'the contact address on our app store page');
const errorLine = (e?: string) => (e ? `<p class="error" role="alert">${esc(e)}</p>` : '');

const WHAT_HAPPENS = `<p>Deleting removes your account, your phone number if you gave one, and your reports and photos that no city office has received yet.
Reports already sent to a city office stay in its case, but your number, note and location are removed from our copy.</p>`;

export function phoneForm(c: AppConfig, error?: string): string {
  return page('Delete your data', `<h1>Delete your BiyaheKo data</h1>${WHAT_HAPPENS}
<h2>If you use the app without a number</h2><p>Open the app and choose <b>Me → Delete what I sent</b>. Only that phone can show which reports are yours, so do this before you uninstall. Already uninstalled? Write to ${contact(c)} with the report number.</p>
<h2>If you log in with a mobile number (city staff)</h2>${errorLine(error)}
<form method="post" action="/delete-account/code"><label for="phone">Mobile number you log in with</label><input id="phone" name="phone" type="tel" autocomplete="tel" placeholder="09171234567" required><button>Send me a code</button></form>
<p>Questions: ${contact(c)}.</p>`);
}

export function codeForm(c: AppConfig, phone: string, error?: string): string {
  return page('Confirm deletion', `<h1>Enter the 6-digit code</h1>${WHAT_HAPPENS}${errorLine(error)}
<form method="post" action="/delete-account/confirm"><input type="hidden" name="phone" value="${esc(phone)}"><label for="code">Code we sent by text</label><input id="code" name="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" required><button>Delete my account</button></form>
<p>No code? Wait a minute, then <a href="/delete-account">start again</a>. Questions: ${contact(c)}.</p>`);
}

export function deletedPage(c: AppConfig): string {
  return page('Account deleted', `<h1>Your account is deleted</h1><p>Trips and places saved on your phone are not on our server. Remove them in the app under Me, or by uninstalling it.</p><p>Questions: ${contact(c)}.</p>`);
}

export function privacyPage(c: AppConfig): string {
  const who = esc(c.operatorName ?? 'the BiyaheKo team');
  return page('Privacy notice', `<h1>Privacy notice</h1>
<p>BiyaheKo is run by ${who}. This notice follows the Data Privacy Act of 2012 (RA 10173).</p>
<h2>What stays on your phone</h2><p>Your searches, saved places, recent trips, passenger type (student, senior, PWD) and settings. Routes are planned on your phone. We do not receive them.</p>
<h2>Your location</h2><p>The app uses your location while it is open, to find stops near you and to tell you when to get off. It stays on your phone unless you choose to share a vehicle, a queue or a flood, or attach a location to a report.</p>
<h2>What we receive when you choose to send it</h2><ul>
<li><b>A random code for your phone</b>, made by the app the first time you send something, so that you can follow or delete your reports. It says nothing about who you are.</li>
<li><b>Mobile number</b>, only for city staff and moderators who log in. Stored encrypted.</li>
<li><b>Reports:</b> vehicle number, fare, place, time, your note and an optional photo. Hidden photo data such as GPS is removed. A moderator checks the report, then the city office in charge receives it.</li>
<li><b>Live sightings:</b> route and position, shown to others without your name, and deleted when they expire.</li>
<li><b>Route corrections</b> you send.</li></ul>
<h2>Who receives data</h2><p>The city or municipal transport office for overcharge reports, our text-message provider for staff login codes, our hosting provider, and Google Maps when a map is shown.</p>
<h2>How long we keep it</h2><p>Until you delete it. Reports a city office has received stay without your name, number, note or location.</p>
<h2>Your rights</h2><p>You can ask to see, correct or delete your data, object to its use, or complain to the <a href="https://privacy.gov.ph">National Privacy Commission</a>. <a href="/delete-account">Delete your data here</a>, or write to ${contact(c)}.</p>`);
}
