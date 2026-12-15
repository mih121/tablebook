// Called by the restaurant's one-click page (/r/<token>?a=confirm|rebook|cancel).
// Auth = the secret token from the email link. Deploy with --no-verify-jwt.
import { admin, findFreeTable, handle, HttpError, json, RESTAURANT_FIELDS, sha256 } from '../_shared/common.ts';
import { infoEmail, sendMail, sendPush } from '../_shared/notify.ts';
import { formatInZone, isValidSlot } from '../_shared/time.ts';

type Body = { token: string; action: 'view' | 'confirm' | 'cancel' | 'rebook'; new_starts_at?: string; message?: string };

Deno.serve(handle(async (req) => {
  const db = admin();
  const b = (await req.json()) as Body;
  if (!b.token || b.token.length < 20) throw new HttpError(400, 'Invalid link');

  const { data: res } = await db.from('reservations')
    .select(`*, restaurant:restaurants(${RESTAURANT_FIELDS}), table:restaurant_tables!reservations_table_id_fkey(id,label,seats)`)
    .eq('action_token_hash', await sha256(b.token)).maybeSingle();
  if (!res) throw new HttpError(404, 'This link is not valid');
  if (new Date(res.ends_at).getTime() < Date.now() - 86400000) throw new HttpError(410, 'This booking is in the past');

  const r = res.restaurant;
  const view = async () => {
    const { data: fresh } = await db.from('reservations')
      .select(`*, table:restaurant_tables!reservations_table_id_fkey(label,seats), proposed_table:restaurant_tables!reservations_proposed_table_id_fkey(label,seats)`)
      .eq('id', res.id).single();
    return {
      reservation: {
        id: fresh.id, status: fresh.status, cancelled_by: fresh.cancelled_by,
        customer_name: fresh.customer_name, customer_phone: fresh.customer_phone, customer_email: fresh.customer_email,
        party_size: fresh.party_size, note: fresh.note, starts_at: fresh.starts_at,
        table_label: fresh.table?.label, proposed_starts_at: fresh.proposed_starts_at,
        proposed_table_label: fresh.proposed_table?.label ?? null, restaurant_message: fresh.restaurant_message,
      },
      restaurant: {
        name: r.name, timezone: r.timezone, open_time: r.open_time, close_time: r.close_time,
        closed_weekdays: r.closed_weekdays, slot_minutes: r.slot_minutes, booking_minutes: r.booking_minutes,
        max_days_ahead: r.max_days_ahead,
      },
    };
  };

  if (b.action === 'view') return json(await view());

  const details = (when: Date, table: string) => ({
    restaurantName: r.name, guestName: res.customer_name, guestPhone: res.customer_phone,
    partySize: res.party_size, when: formatInZone(when, r.timezone), table, note: res.note,
  });
  const update = async (patch: Record<string, unknown>) => {
    const { error } = await db.from('reservations').update(patch).eq('id', res.id);
    if (error?.code === '23P01') throw new HttpError(409, 'That table is now taken by another booking at this time. Propose another time instead.');
    if (error) throw error;
  };
  const tellGuest = async (title: string, body: string, when: Date, table: string) => {
    await sendPush(res.push_token, title, body, { reservationId: res.id });
    if (res.customer_email) await sendMail({ to: res.customer_email, ...infoEmail(title, body, details(when, table)) });
  };
  const startsAt = new Date(res.starts_at);

  if (b.action === 'confirm') {
    if (res.status === 'cancelled' && res.cancelled_by === 'guest') throw new HttpError(409, 'The guest already cancelled this booking.');
    if (res.status !== 'confirmed') {
      await update({ status: 'confirmed', cancelled_by: null, proposed_starts_at: null, proposed_table_id: null, restaurant_message: null });
      await tellGuest(`Booking confirmed ✓`, `${r.name} confirmed your table for ${res.party_size} on ${formatInZone(startsAt, r.timezone)}.`, startsAt, res.table.label);
    }
    return json(await view());
  }

  if (b.action === 'cancel') {
    if (res.status !== 'cancelled') {
      await update({ status: 'cancelled', cancelled_by: 'restaurant', proposed_starts_at: null, proposed_table_id: null, restaurant_message: String(b.message ?? '').slice(0, 300) || null });
      await tellGuest('Booking cancelled', `${r.name} could not accept your booking for ${formatInZone(startsAt, r.timezone)}. Sorry!`, startsAt, res.table.label);
    }
    return json(await view());
  }

  if (b.action === 'rebook') {
    if (res.status === 'cancelled' && res.cancelled_by === 'guest') throw new HttpError(409, 'The guest already cancelled this booking.');
    const newStart = new Date(String(b.new_starts_at));
    if (isNaN(newStart.getTime()) || !isValidSlot(r, newStart)) throw new HttpError(400, 'Pick a valid time within opening hours');
    const newEnd = new Date(newStart.getTime() + r.booking_minutes * 60000);
    const table = await findFreeTable(db, r.id, res.party_size, newStart, newEnd, res.table_id, res.id);
    if (!table) throw new HttpError(409, 'No free table for this party at that time. Try another time.');
    await update({
      status: 'rebook_proposed', cancelled_by: null, proposed_starts_at: newStart.toISOString(),
      proposed_table_id: table.id, restaurant_message: String(b.message ?? '').slice(0, 300) || null,
    });
    await tellGuest('New time proposed', `${r.name} can't do ${formatInZone(startsAt, r.timezone)} but offers ${formatInZone(newStart, r.timezone)}. Open the app to accept or decline.`, newStart, table.label);
    return json(await view());
  }

  throw new HttpError(400, 'Unknown action');
}));
