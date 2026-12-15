// Guest actions from the app: cancel, accept or decline a time the restaurant proposed.
import { admin, handle, HttpError, json, requireUser, RESTAURANT_FIELDS } from '../_shared/common.ts';
import { infoEmail, sendMail } from '../_shared/notify.ts';
import { formatInZone } from '../_shared/time.ts';

type Body = { reservation_id: string; action: 'cancel' | 'accept_rebook' | 'decline_rebook' };

Deno.serve(handle(async (req) => {
  const db = admin();
  const user = await requireUser(req, db);
  const b = (await req.json()) as Body;

  const { data: res } = await db.from('reservations')
    .select(`*, restaurant:restaurants(${RESTAURANT_FIELDS}), table:restaurant_tables!reservations_table_id_fkey(label,seats), proposed_table:restaurant_tables!reservations_proposed_table_id_fkey(label,seats)`)
    .eq('id', b.reservation_id).eq('user_id', user.id).maybeSingle();
  if (!res) throw new HttpError(404, 'Booking not found');
  const r = res.restaurant;

  const mailRestaurant = (title: string, intro: string, when: string, table: string) =>
    sendMail({
      to: r.notify_email,
      ...infoEmail(title, intro, {
        restaurantName: r.name, guestName: res.customer_name, guestPhone: res.customer_phone,
        partySize: res.party_size, when: formatInZone(when, r.timezone), table, note: res.note,
      }),
    });

  if (b.action === 'cancel') {
    if (res.status === 'cancelled') return json({ ok: true });
    if (new Date(res.starts_at).getTime() < Date.now()) throw new HttpError(400, 'This booking has already started');
    await db.from('reservations').update({ status: 'cancelled', cancelled_by: 'guest', proposed_starts_at: null, proposed_table_id: null }).eq('id', res.id);
    await mailRestaurant('Guest cancelled', `${res.customer_name} cancelled their booking. The table is free again.`, res.starts_at, res.table.label);
    return json({ ok: true });
  }

  if (res.status !== 'rebook_proposed' || !res.proposed_starts_at) throw new HttpError(400, 'There is no new time to respond to');

  if (b.action === 'accept_rebook') {
    const start = new Date(res.proposed_starts_at);
    if (start.getTime() < Date.now()) throw new HttpError(400, 'The proposed time has passed');
    const end = new Date(start.getTime() + r.booking_minutes * 60000);
    const { error } = await db.from('reservations').update({
      status: 'confirmed', starts_at: start.toISOString(), ends_at: end.toISOString(),
      table_id: res.proposed_table_id ?? res.table_id, proposed_starts_at: null, proposed_table_id: null,
    }).eq('id', res.id);
    if (error?.code === '23P01') throw new HttpError(409, 'Sorry, that time was just taken. Please book again.');
    if (error) throw error;
    await mailRestaurant('Guest accepted the new time ✓', `${res.customer_name} accepted your proposed time. The booking is confirmed.`, start.toISOString(), res.proposed_table?.label ?? res.table.label);
    return json({ ok: true });
  }

  if (b.action === 'decline_rebook') {
    await db.from('reservations').update({ status: 'cancelled', cancelled_by: 'guest', proposed_starts_at: null, proposed_table_id: null }).eq('id', res.id);
    await mailRestaurant('Guest declined the new time', `${res.customer_name} declined your proposed time, so the booking is cancelled.`, res.proposed_starts_at, res.proposed_table?.label ?? res.table.label);
    return json({ ok: true });
  }

  throw new HttpError(400, 'Unknown action');
}));
