/**
 * Launch offer: Premium free for everyone for 4 weeks, from 12 December 2026
 * until midnight India time after 8 January 2027. Read by the server (api/_tier.ts)
 * and the screens; after it ends, everyone is back on their own plan by itself.
 */
export const FREE_PREMIUM_ENDS = Date.parse('2027-01-09T00:00:00+05:30');
/** The last day of the offer, as the screens say it. */
export const FREE_PREMIUM_LAST_DAY = '8 January';

export const freePremiumNow = (now = Date.now()) => now < FREE_PREMIUM_ENDS;
