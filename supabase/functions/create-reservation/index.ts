// Guest creates a booking → row inserted as 'pending' → restaurant gets an email with 3 one-click buttons.
import { admin, handle, HttpError, json, randomToken, requireUser, RESTAURANT_FIELDS, sha256 } from '../_shared/common.ts';
import { newBookingEmail, sendMail } from '../_shared/notify.ts';
import { formatInZone, isValidSlot } from '../_shared/time.ts';

type Body = {
  restaurant_id: string; table_id: string; starts_at: string; party_size: number;
  customer_name: string; customer_phone: string; customer_email?: string; note?: string; push_token?: string;
};

const clean = (s: unknown, max: number) => String(s ?? '').trim().slice(0, max);

Deno.serve(handle(async (req) => {
  const db = admin();
  const user = await requireUser(req, db);
  const b = (await req.json()) as Body;

  const name = clean(b.customer_name, 80);
  const phone = clean(b.customer_phone, 40);
  const email = clean(b.customer_email, 120) || null;
  const note = clean(b.note, 500) || null;
  const party = Math.floor(Number(b.party_size));
  if (!name || name.length < 2) throw new HttpError(400, 'Please enter your name');
  if (!/^[+\d][\d\s\-()]{5,}$/.test(phone)) throw new HttpError(400, 'Please enter a valid phone number');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new HttpError(400, 'Please enter a valid email');
  if (!(party >= 1 && party <= 30)) throw new HttpError(400, 'Invalid number of guests');

  const { data: r } = await db.from('restaurants').select(RESTAURANT_FIELDS)
    .eq('id', b.restaurant_id).eq('is_active', true).maybeSingle();
  if (!r) throw new HttpError(404, 'Restaurant not found');

  const { data: t } = await db.from('restaurant_tables').select('id,label,seats,min_party')
    .eq('id', b.table_id).eq('restaurant_id', r.id).eq('is_active', true).maybeSingle();
  if (!t) throw new HttpError(404, 'Table not found');
  if (party > t.seats) throw new HttpError(400, `Table ${t.label} seats max ${t.seats}`);
  if (party < t.min_party) throw new HttpError(400, `Table ${t.label} needs at least ${t.min_party} guests`);

  const startsAt = new Date(b.starts_at);
  if (isNaN(startsAt.getTime()) || !isValidSlot(r, startsAt)) throw new HttpError(400, 'That time is not available');
  const endsAt = new Date(startsAt.getTime() + r.booking_minutes * 60000);

  // Anti-spam: max 3 open bookings per guest
  const { count } = await db.from('reservations').select('id', { count: 'exact', head: true })
    .eq('user_id', user.id).in('status', ['pending', 'confirmed', 'rebook_proposed'])
    .gt('starts_at', new Date().toISOString());
  if ((count ?? 0) >= 3) throw new HttpError(429, 'You already have 3 upcoming bookings');

  const token = randomToken();
  const { data: res, error } = await db.from('reservations').insert({
    restaurant_id: r.id, table_id: t.id, user_id: user.id,
    customer_name: name, customer_phone: phone, customer_email: email, note,
    party_size: party, starts_at: startsAt.toISOString(), ends_at: endsAt.toISOString(),
    action_token_hash: await sha256(token), push_token: clean(b.push_token, 200) || null,
  }).select('*').single();
  if (error) {
    if (error.code === '23P01') throw new HttpError(409, 'Sorry, that table was just booked. Please pick another.');
    throw error;
  }

  const base = (Deno.env.get('PUBLIC_APP_URL') ?? '').replace(/\/$/, '');
  const link = (a: string) => `${base}/r/${token}?a=${a}`;
  const mail = newBookingEmail({
    restaurantName: r.name, guestName: name, guestPhone: phone, guestEmail: email,
    partySize: party, when: formatInZone(startsAt, r.timezone), table: `${t.label} (${t.seats} seats)`, note,
  }, { confirm: link('confirm'), rebook: link('rebook'), cancel: link('cancel') });
  const sent = await sendMail({ to: r.notify_email, ...mail });
  if (sent) await db.from('reservations').update({ email_sent: true }).eq('id', res.id);

  const { action_token_hash: _h, push_token: _p, ...safe } = res;
  return json({ reservation: { ...safe, email_sent: sent } }, 201);
}));
