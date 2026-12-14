import { freePremiumNow } from '../src/lib/freePremium';
import { COMMON_ROOM_PUBLISHABLE_KEY, COMMON_ROOM_SUPABASE_URL } from '../src/lib/commonRoomConfig';

// Shared by the assistants (api/ask.ts, api/rubrics.ts): who is asking, whether
// they have Premium, and the free daily allowance. Files starting with "_" are
// not deployed as endpoints of their own.

/**
 * Counts one request per account (or network, signed out) against today's
 * `limit` (dailyLimit in src/features/ask/freeDaily.ts); false once it is used up.
 * shortcut: counted in this server instance's memory, so a new instance starts
 * from zero; move to a shared store (or Common Room's database) when abuse shows.
 */
const freeUse = new Map<string, { day: string; n: number }>();
export function takeFreeQuestion(who: string, limit: number): boolean {
  const day = new Date().toISOString().slice(0, 10);
  const u = freeUse.get(who);
  const n = u && u.day === day ? u.n : 0;
  if (n >= limit) return false;
  freeUse.set(who, { day, n: n + 1 });
  return true;
}

/**
 * The signed-in Common Room user behind a bearer token, and whether they have
 * Common Room Premium (also HOM-COMPASS Premium). An invalid token is no user;
 * until Common Room's is_premium() exists, nobody is premium.
 */
export async function commonRoomUser(token: string): Promise<{ id: string; premium: boolean } | null> {
  const headers = { apikey: COMMON_ROOM_PUBLISHABLE_KEY, authorization: `Bearer ${token}` };
  const user = await fetch(`${COMMON_ROOM_SUPABASE_URL}/auth/v1/user`, { headers });
  if (!user.ok) return null;
  const { id } = (await user.json()) as { id?: unknown };
  if (typeof id !== 'string') return null;
  const rpc = await fetch(`${COMMON_ROOM_SUPABASE_URL}/rest/v1/rpc/is_premium`, {
    method: 'POST',
    headers: { ...headers, 'content-type': 'application/json' },
    body: '{}',
  });
  return { id, premium: rpc.ok && (await rpc.json()) === true };
}

/** The plan a request runs on: Premium for Common Room Premium members, and for everyone during the free-Premium offer. */
export const tierOf = (premium: boolean | undefined, now = Date.now()): 'free' | 'premium' =>
  premium || freePremiumNow(now) ? 'premium' : 'free';

export const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** The caller's network address, for counting signed-out free requests. */
export const clientIp = (request: Request) => (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
