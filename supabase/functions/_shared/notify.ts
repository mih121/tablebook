// Outgoing notifications: email (Gmail SMTP or Resend) and Expo push.
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';

export type Mail = { to: string; subject: string; html: string; text: string };

/**
 * Sends an email. Two options, set with `supabase secrets set`:
 *  A) RESEND_API_KEY + MAIL_FROM            (recommended, HTTPS API, best deliverability)
 *  B) GMAIL_USER + GMAIL_APP_PASSWORD       (a Gmail account sends via smtp.gmail.com:465)
 * Supabase Edge Functions block ports 25 and 587, so Gmail must use port 465.
 */
export async function sendMail(mail: Mail): Promise<boolean> {
  try {
    const resendKey = Deno.env.get('RESEND_API_KEY');
    if (resendKey) {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: Deno.env.get('MAIL_FROM') ?? 'TableBook <onboarding@resend.dev>',
          to: [mail.to], subject: mail.subject, html: mail.html, text: mail.text,
        }),
      });
      if (!r.ok) console.error('Resend error', r.status, await r.text());
      return r.ok;
    }
    const user = Deno.env.get('GMAIL_USER');
    const pass = Deno.env.get('GMAIL_APP_PASSWORD');
    if (!user || !pass) {
      console.error('No mail provider configured (set RESEND_API_KEY or GMAIL_USER + GMAIL_APP_PASSWORD)');
      return false;
    }
    const client = new SMTPClient({
      connection: { hostname: 'smtp.gmail.com', port: 465, tls: true, auth: { username: user, password: pass } },
    });
    await client.send({
      from: `TableBook <${user}>`, to: mail.to, subject: mail.subject, content: mail.text, html: mail.html,
    });
    await client.close();
    return true;
  } catch (e) {
    console.error('sendMail failed', e);
    return false;
  }
}

/** Expo push notification to the guest's phone (no-op if no token). */
export async function sendPush(token: string | null | undefined, title: string, body: string, data: Record<string, unknown> = {}) {
  if (!token) return;
  try {
    const r = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ to: token, title, body, data, sound: 'default' }),
    });
    if (!r.ok) console.error('Push error', r.status, await r.text());
  } catch (e) {
    console.error('sendPush failed', e);
  }
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export type MailDetails = {
  restaurantName: string; guestName: string; guestPhone: string; guestEmail?: string | null;
  partySize: number; when: string; table: string; note?: string | null;
};

function detailsTable(d: MailDetails) {
  const rows: [string, string][] = [
    ['When', d.when], ['Guests', String(d.partySize)], ['Table', d.table],
    ['Name', d.guestName], ['Phone', d.guestPhone],
  ];
  if (d.guestEmail) rows.push(['Email', d.guestEmail]);
  if (d.note) rows.push(['Note', d.note]);
  return `<table cellpadding="6" style="border-collapse:collapse;font-size:15px;margin:8px 0 20px">${rows
    .map(([k, v]) => `<tr><td style="color:#6b6b6b;padding-right:16px">${esc(k)}</td><td style="font-weight:600">${esc(v)}</td></tr>`)
    .join('')}</table>`;
}

const btn = (href: string, label: string, bg: string) =>
  `<a href="${esc(href)}" style="display:inline-block;background:${bg};color:#fff;text-decoration:none;font-weight:700;padding:12px 22px;border-radius:10px;margin:0 8px 10px 0;font-size:15px">${esc(label)}</a>`;

function wrap(inner: string) {
  return `<!doctype html><html><body style="margin:0;background:#f6f3ef;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1c1917">
<div style="max-width:560px;margin:0 auto;padding:24px"><div style="background:#fff;border-radius:16px;padding:28px">${inner}</div>
<p style="font-size:12px;color:#8a8580;text-align:center;margin-top:16px">Sent by TableBook</p></div></body></html>`;
}

/** The email the restaurant gets for a new booking: three one-click buttons. */
export function newBookingEmail(d: MailDetails, links: { confirm: string; rebook: string; cancel: string }): Omit<Mail, 'to'> {
  const html = wrap(`
<h2 style="margin:0 0 4px">New table request</h2>
<p style="margin:0 0 12px;color:#57534e">${esc(d.restaurantName)}</p>
${detailsTable(d)}
${btn(links.confirm, '✓ Confirm', '#15803d')}${btn(links.rebook, '↻ Propose another time', '#b45309')}${btn(links.cancel, '✕ Cancel', '#b91c1c')}
<p style="font-size:13px;color:#78716c;margin-top:14px">One click is enough. The guest is notified in the app immediately.</p>`);
  const text = `New table request at ${d.restaurantName}
When: ${d.when}
Guests: ${d.partySize}
Table: ${d.table}
Name: ${d.guestName}
Phone: ${d.guestPhone}${d.note ? `\nNote: ${d.note}` : ''}

Confirm: ${links.confirm}
Propose another time: ${links.rebook}
Cancel: ${links.cancel}`;
  return { subject: `New booking: ${d.partySize} guests · ${d.when} · ${d.guestName}`, html, text };
}

/** Short informational email (guest cancelled / accepted / declined, or status to the guest). */
export function infoEmail(title: string, intro: string, d: MailDetails, link?: { href: string; label: string }): Omit<Mail, 'to'> {
  const html = wrap(`<h2 style="margin:0 0 8px">${esc(title)}</h2><p style="margin:0 0 8px;color:#57534e">${esc(intro)}</p>${detailsTable(d)}${link ? btn(link.href, link.label, '#1c1917') : ''}`);
  const text = `${title}\n${intro}\n\nWhen: ${d.when}\nGuests: ${d.partySize}\nTable: ${d.table}\nName: ${d.guestName}\nPhone: ${d.guestPhone}${link ? `\n\n${link.label}: ${link.href}` : ''}`;
  return { subject: `${title} · ${d.when} · ${d.guestName}`, html, text };
}
