import { FunctionsHttpError } from '@supabase/supabase-js';
import demoData from './demo-data.json';
import { IS_DEMO, supabase } from './supabase';
import { formatInZone, isValidSlot } from './time';
import type {
  ActionView, GuestAction, MenuCategory, MenuItem, MyReservation, NewReservation, Reservation,
  Restaurant, RestaurantActionName, RestaurantDetail, RestaurantTable,
} from './types';

export { IS_DEMO };

const RESTAURANT_COLS =
  'id,name,cuisine,description,address,phone,image_url,accent_color,timezone,open_time,close_time,closed_weekdays,slot_minutes,booking_minutes,max_days_ahead,floor_width,floor_height,floor_decor';
const MY_RES_SELECT =
  '*, restaurant:restaurants(id,name,address,phone,timezone,accent_color), table:restaurant_tables!reservations_table_id_fkey(label,seats), proposed_table:restaurant_tables!reservations_proposed_table_id_fkey(label,seats)';

export interface Api {
  ensureSession(): Promise<void>;
  listRestaurants(): Promise<Restaurant[]>;
  getRestaurant(id: string): Promise<RestaurantDetail>;
  busyTables(restaurantId: string, from: Date, to: Date): Promise<Set<string>>;
  createReservation(input: NewReservation): Promise<Reservation>;
  myReservations(): Promise<MyReservation[]>;
  /** Calls `onChange` whenever one of my bookings changes (e.g. restaurant confirms). Returns unsubscribe. */
  subscribeMine(onChange: () => void): () => void;
  guestAction(reservationId: string, action: GuestAction): Promise<void>;
  restaurantAction(token: string, action: RestaurantActionName, extra?: { new_starts_at?: string; message?: string }): Promise<ActionView>;
}

// ───────────────────────────── Real backend (Supabase) ─────────────────────────────

async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase!.functions.invoke(name, { body });
  if (error) {
    let msg = 'Something went wrong. Please try again.';
    if (error instanceof FunctionsHttpError) {
      try { msg = (await error.context.json()).error ?? msg; } catch {}
    } else if (error.message) msg = error.message.includes('fetch') ? 'No connection. Check your internet.' : error.message;
    throw new Error(msg);
  }
  return data as T;
}

const sortMenu = (cats: (Omit<MenuCategory, 'items'> & { menu_items: MenuItem[] })[]): MenuCategory[] =>
  cats.sort((a, b) => a.position - b.position).map(({ menu_items, ...c }) => ({
    ...c, items: menu_items.filter((i) => i.is_available).sort((a, b) => a.position - b.position),
  }));

const realApi: Api = {
  async ensureSession() {
    const { data } = await supabase!.auth.getSession();
    if (!data.session) {
      const { error } = await supabase!.auth.signInAnonymously();
      if (error) throw new Error('Could not start a session: ' + error.message);
    }
  },
  async listRestaurants() {
    const { data, error } = await supabase!.from('restaurants').select(RESTAURANT_COLS).eq('is_active', true).order('name');
    if (error) throw error;
    return data as unknown as Restaurant[];
  },
  async getRestaurant(id) {
    const [r, t, m] = await Promise.all([
      supabase!.from('restaurants').select(RESTAURANT_COLS).eq('id', id).single(),
      supabase!.from('restaurant_tables').select('*').eq('restaurant_id', id).eq('is_active', true).order('label'),
      supabase!.from('menu_categories').select('id,name,position, menu_items(*)').eq('restaurant_id', id),
    ]);
    if (r.error) throw r.error;
    if (t.error) throw t.error;
    if (m.error) throw m.error;
    return { restaurant: r.data as unknown as Restaurant, tables: t.data as RestaurantTable[], menu: sortMenu(m.data as never) };
  },
  async busyTables(restaurantId, from, to) {
    const { data, error } = await supabase!.rpc('busy_tables', { p_restaurant: restaurantId, p_from: from.toISOString(), p_to: to.toISOString() });
    if (error) throw error;
    return new Set((data as string[]) ?? []);
  },
  async createReservation(input) {
    await realApi.ensureSession();
    return (await invoke<{ reservation: Reservation }>('create-reservation', { ...input })).reservation;
  },
  async myReservations() {
    await realApi.ensureSession();
    const { data, error } = await supabase!.from('reservations').select(MY_RES_SELECT).order('starts_at', { ascending: false }).limit(50);
    if (error) throw error;
    return data as unknown as MyReservation[];
  },
  subscribeMine(onChange) {
    let channel: ReturnType<NonNullable<typeof supabase>['channel']> | null = null;
    let closed = false;
    supabase!.auth.getUser().then(({ data }) => {
      if (closed || !data.user) return;
      channel = supabase!.channel('my-reservations')
        .on('postgres_changes', { event: '*', schema: 'public', table: 'reservations', filter: `user_id=eq.${data.user.id}` }, onChange)
        .subscribe();
    });
    return () => { closed = true; if (channel) supabase!.removeChannel(channel); };
  },
  async guestAction(reservationId, action) {
    await invoke('guest-action', { reservation_id: reservationId, action });
  },
  async restaurantAction(token, action, extra) {
    return invoke<ActionView>('restaurant-action', { token, action, ...extra });
  },
};

// ───────────────────────────── Demo backend (in memory) ─────────────────────────────

type DemoRes = Reservation & { token: string };
const demo = {
  restaurants: demoData.restaurants as unknown as Restaurant[],
  tables: demoData.tables as unknown as RestaurantTable[],
  reservations: [] as DemoRes[],
  listeners: new Set<() => void>(),
};
const emit = () => demo.listeners.forEach((l) => l());
const wait = (ms = 250) => new Promise((r) => setTimeout(r, ms));
const overlaps = (r: Reservation, from: Date, to: Date) =>
  new Date(r.starts_at) < to && new Date(r.ends_at) > from;
const holds = (r: Reservation) => r.status === 'pending' || r.status === 'confirmed';

function demoMine(r: DemoRes): MyReservation & { demo_token: string } {
  const rest = demo.restaurants.find((x) => x.id === r.restaurant_id)!;
  const t = demo.tables.find((x) => x.id === r.table_id);
  const pt = demo.tables.find((x) => x.id === r.proposed_table_id);
  const { token, ...res } = r;
  return {
    ...res, demo_token: token,
    restaurant: { id: rest.id, name: rest.name, address: rest.address, phone: rest.phone, timezone: rest.timezone, accent_color: rest.accent_color },
    table: t ? { label: t.label, seats: t.seats } : null,
    proposed_table: pt ? { label: pt.label, seats: pt.seats } : null,
  };
}

const demoApi: Api = {
  async ensureSession() {},
  async listRestaurants() { await wait(); return demo.restaurants; },
  async getRestaurant(id) {
    await wait();
    const restaurant = demo.restaurants.find((r) => r.id === id);
    if (!restaurant) throw new Error('Restaurant not found');
    const cats = demoData.categories.filter((c) => c.restaurant_id === id).map((c) => ({
      ...c, menu_items: demoData.items.filter((i) => i.category_id === c.id) as unknown as MenuItem[],
    }));
    return { restaurant, tables: demo.tables.filter((t) => t.restaurant_id === id), menu: sortMenu(cats) };
  },
  async busyTables(restaurantId, from, to) {
    await wait(120);
    const busy = new Set(demo.reservations.filter((r) => r.restaurant_id === restaurantId && holds(r) && overlaps(r, from, to)).map((r) => r.table_id));
    // Make the demo floor look lived-in: a few tables are "taken" depending on the time.
    const tables = demo.tables.filter((t) => t.restaurant_id === restaurantId);
    const seed = Math.floor(from.getTime() / 1800000);
    tables.forEach((t, i) => { if ((seed * 7 + i * 13) % 5 === 0) busy.add(t.id); });
    return busy;
  },
  async createReservation(input) {
    await wait(600);
    const rest = demo.restaurants.find((r) => r.id === input.restaurant_id);
    const table = demo.tables.find((t) => t.id === input.table_id);
    if (!rest || !table) throw new Error('Not found');
    const start = new Date(input.starts_at);
    if (!isValidSlot(rest, start)) throw new Error('That time is not available');
    const end = new Date(start.getTime() + rest.booking_minutes * 60000);
    if ((await demoApi.busyTables(rest.id, start, end)).has(table.id)) throw new Error('Sorry, that table was just booked. Please pick another.');
    const r: DemoRes = {
      id: Math.random().toString(36).slice(2), token: Math.random().toString(36).slice(2) + Date.now().toString(36),
      restaurant_id: rest.id, table_id: table.id, customer_name: input.customer_name, customer_phone: input.customer_phone,
      customer_email: input.customer_email || null, party_size: input.party_size, starts_at: start.toISOString(),
      ends_at: end.toISOString(), note: input.note || null, status: 'pending', cancelled_by: null,
      proposed_starts_at: null, proposed_table_id: null, restaurant_message: null, created_at: new Date().toISOString(),
    };
    demo.reservations.unshift(r);
    emit();
    const { token: _t, ...out } = r;
    return out;
  },
  async myReservations() { await wait(150); return demo.reservations.map(demoMine); },
  subscribeMine(onChange) { demo.listeners.add(onChange); return () => { demo.listeners.delete(onChange); }; },
  async guestAction(id, action) {
    await wait(400);
    const r = demo.reservations.find((x) => x.id === id);
    if (!r) throw new Error('Booking not found');
    if (action === 'cancel' || action === 'decline_rebook') Object.assign(r, { status: 'cancelled', cancelled_by: 'guest', proposed_starts_at: null });
    if (action === 'accept_rebook' && r.proposed_starts_at) {
      const rest = demo.restaurants.find((x) => x.id === r.restaurant_id)!;
      const s = new Date(r.proposed_starts_at);
      Object.assign(r, {
        status: 'confirmed', starts_at: s.toISOString(), ends_at: new Date(s.getTime() + rest.booking_minutes * 60000).toISOString(),
        table_id: r.proposed_table_id ?? r.table_id, proposed_starts_at: null, proposed_table_id: null,
      });
    }
    emit();
  },
  async restaurantAction(token, action, extra) {
    await wait(400);
    const r = demo.reservations.find((x) => x.token === token);
    if (!r) throw new Error('This link is not valid (demo bookings disappear when the app reloads).');
    const rest = demo.restaurants.find((x) => x.id === r.restaurant_id)!;
    if ((action === 'confirm' || action === 'rebook') && r.status === 'cancelled' && r.cancelled_by === 'guest')
      throw new Error('The guest already cancelled this booking.');
    if (action === 'confirm') Object.assign(r, { status: 'confirmed', cancelled_by: null, proposed_starts_at: null, proposed_table_id: null });
    if (action === 'cancel') Object.assign(r, { status: 'cancelled', cancelled_by: 'restaurant', proposed_starts_at: null });
    if (action === 'rebook') {
      const s = new Date(String(extra?.new_starts_at));
      if (!isValidSlot(rest, s)) throw new Error('Pick a valid time within opening hours');
      Object.assign(r, { status: 'rebook_proposed', proposed_starts_at: s.toISOString(), proposed_table_id: r.table_id, restaurant_message: extra?.message || null });
    }
    if (action !== 'view') emit();
    const t = demo.tables.find((x) => x.id === r.table_id)!;
    return {
      reservation: {
        id: r.id, status: r.status, cancelled_by: r.cancelled_by, customer_name: r.customer_name,
        customer_phone: r.customer_phone, customer_email: r.customer_email, party_size: r.party_size, note: r.note,
        starts_at: r.starts_at, table_label: t.label, proposed_starts_at: r.proposed_starts_at,
        proposed_table_label: r.proposed_starts_at ? t.label : null, restaurant_message: r.restaurant_message,
      },
      restaurant: {
        name: rest.name, timezone: rest.timezone, open_time: rest.open_time, close_time: rest.close_time,
        closed_weekdays: rest.closed_weekdays, slot_minutes: rest.slot_minutes, booking_minutes: rest.booking_minutes,
        max_days_ahead: rest.max_days_ahead,
      },
    };
  },
};

export const api: Api = IS_DEMO ? demoApi : realApi;

export const statusLabel: Record<Reservation['status'], string> = {
  pending: 'Waiting for restaurant',
  confirmed: 'Confirmed',
  rebook_proposed: 'New time proposed',
  cancelled: 'Cancelled',
};

export { formatInZone };
