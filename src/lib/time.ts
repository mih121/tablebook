// Time helpers that work in the RESTAURANT's time zone, regardless of the phone's zone.
// NOTE: an identical copy lives in supabase/functions/_shared/time.ts — keep them in sync.

export type HoursConfig = {
  timezone: string;
  open_time: string; // 'HH:MM' or 'HH:MM:SS'
  close_time: string;
  closed_weekdays: number[]; // 0 = Sunday
  slot_minutes: number;
  booking_minutes: number;
  max_days_ahead: number;
};

const pad = (n: number) => String(n).padStart(2, '0');

function partsInZone(date: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', weekday: 'short',
  });
  const p: Record<string, string> = {};
  for (const x of f.formatToParts(date)) p[x.type] = x.value;
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(p.weekday);
  return { y: +p.year, m: +p.month, d: +p.day, h: +p.hour % 24, min: +p.minute, s: +p.second, weekday: wd };
}

/** Minutes the zone is ahead of UTC at a given instant. */
function offsetMinutes(date: Date, timeZone: string) {
  const p = partsInZone(date, timeZone);
  const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

/** Convert a wall-clock date + time in `timeZone` to a real instant. dateStr 'YYYY-MM-DD', timeStr 'HH:MM'. */
export function zonedToUtc(dateStr: string, timeStr: string, timeZone: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [h, min] = timeStr.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, min);
  const off1 = offsetMinutes(new Date(guess), timeZone);
  let t = guess - off1 * 60000;
  const off2 = offsetMinutes(new Date(t), timeZone);
  if (off2 !== off1) t = guess - off2 * 60000;
  return new Date(t);
}

/** 'YYYY-MM-DD' of an instant, in the zone. */
export function dateKeyInZone(date: Date, timeZone: string) {
  const p = partsInZone(date, timeZone);
  return `${p.y}-${pad(p.m)}-${pad(p.d)}`;
}

/** 'HH:MM' of an instant, in the zone. */
export function timeKeyInZone(date: Date, timeZone: string) {
  const p = partsInZone(date, timeZone);
  return `${pad(p.h)}:${pad(p.min)}`;
}

const toMin = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };

/** Bookable days, starting today (in the restaurant's zone). */
export function bookableDays(cfg: HoursConfig, now = new Date(), count = 14) {
  const days: { key: string; weekday: number; label: string; sub: string }[] = [];
  const today = partsInZone(now, cfg.timezone);
  const base = Date.UTC(today.y, today.m - 1, today.d);
  for (let i = 0; i < Math.min(count, cfg.max_days_ahead + 1); i++) {
    const dt = new Date(base + i * 86400000);
    const weekday = dt.getUTCDay();
    if (cfg.closed_weekdays.includes(weekday)) continue;
    const key = `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
    const label = i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][weekday];
    const sub = `${dt.getUTCDate()}.${dt.getUTCMonth() + 1}.`;
    days.push({ key, weekday, label, sub });
  }
  return days;
}

/** Start times for a day. Last seating is 60 min before closing. Past times are skipped. */
export function timeSlots(cfg: HoursConfig, dateKey: string, now = new Date()) {
  const open = toMin(cfg.open_time);
  let close = toMin(cfg.close_time);
  if (close <= open) close += 24 * 60; // closes after midnight
  const lastStart = close - 60;
  const slots: { time: string; startsAt: Date }[] = [];
  for (let t = open; t <= lastStart; t += cfg.slot_minutes) {
    if (t >= 24 * 60) break; // keep slots on the chosen date
    const time = `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
    const startsAt = zonedToUtc(dateKey, time, cfg.timezone);
    if (startsAt.getTime() > now.getTime() + 15 * 60000) slots.push({ time, startsAt });
  }
  return slots;
}

/** Server-side check: is this instant a valid slot start for the restaurant? */
export function isValidSlot(cfg: HoursConfig, startsAt: Date, now = new Date()) {
  if (startsAt.getTime() <= now.getTime()) return false;
  if (startsAt.getTime() > now.getTime() + (cfg.max_days_ahead + 1) * 86400000) return false;
  const p = partsInZone(startsAt, cfg.timezone);
  if (cfg.closed_weekdays.includes(p.weekday)) return false;
  const dateKey = `${p.y}-${pad(p.m)}-${pad(p.d)}`;
  const time = `${pad(p.h)}:${pad(p.min)}`;
  return timeSlots(cfg, dateKey, new Date(0)).some((s) => s.time === time);
}

/** Human formatting in the restaurant's zone, e.g. 'Fri 19 Dec, 19:30'. */
export function formatInZone(date: Date | string, timeZone: string) {
  const d = typeof date === 'string' ? new Date(date) : date;
  const p = partsInZone(d, timeZone);
  const wd = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][p.weekday];
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][p.m - 1];
  return `${wd} ${p.d} ${mon}, ${pad(p.h)}:${pad(p.min)}`;
}
