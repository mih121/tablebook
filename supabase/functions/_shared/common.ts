import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2';

export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

export function handle(fn: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    try {
      return await fn(req);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.message }, e.status);
      console.error(e);
      return json({ error: 'Something went wrong. Please try again.' }, 500);
    }
  };
}

export function admin(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  });
}

/** Returns the signed-in (possibly anonymous) user from the request's JWT. */
export async function requireUser(req: Request, db: SupabaseClient) {
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!jwt) throw new HttpError(401, 'Not signed in');
  const { data, error } = await db.auth.getUser(jwt);
  if (error || !data.user) throw new HttpError(401, 'Not signed in');
  return data.user;
}

export function randomToken() {
  const b = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((x) => x.toString(16).padStart(2, '0')).join('');
}

export const RESTAURANT_FIELDS =
  'id,name,address,phone,notify_email,timezone,open_time,close_time,closed_weekdays,slot_minutes,booking_minutes,max_days_ahead';

/** Find a free active table with enough seats at [from,to), preferring `preferredId`. */
export async function findFreeTable(
  db: SupabaseClient, restaurantId: string, partySize: number, from: Date, to: Date,
  preferredId: string | null, excludeReservationId: string,
) {
  const { data: tables, error } = await db.from('restaurant_tables')
    .select('id,label,seats,min_party').eq('restaurant_id', restaurantId).eq('is_active', true)
    .gte('seats', partySize).order('seats');
  if (error) throw error;
  const { data: busy, error: e2 } = await db.from('reservations')
    .select('table_id').eq('restaurant_id', restaurantId).in('status', ['pending', 'confirmed'])
    .neq('id', excludeReservationId).lt('starts_at', to.toISOString()).gt('ends_at', from.toISOString());
  if (e2) throw e2;
  const busyIds = new Set((busy ?? []).map((b) => b.table_id));
  const free = (tables ?? []).filter((t) => !busyIds.has(t.id) && t.min_party <= partySize);
  return free.find((t) => t.id === preferredId) ?? free[0] ?? null;
}
