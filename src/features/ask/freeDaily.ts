import { freePremiumNow } from '../../lib/freePremium';

/**
 * Free AI requests a day per account (or network when signed out), shared by
 * Ask the books and Rubrics from old text. The server (api/_tier.ts) enforces
 * it and the screens show it, so both read this one number.
 */
export const FREE_DAILY = 2;

/** Requests a day during the free-Premium offer, for everyone without Common Room Premium. */
export const FREE_PREMIUM_DAILY = 5;

/** Today's allowance: unlimited for Common Room Premium members, FREE_PREMIUM_DAILY during the offer, else FREE_DAILY. */
export const dailyLimit = (member: boolean | undefined, now = Date.now()) =>
  member ? Infinity : freePremiumNow(now) ? FREE_PREMIUM_DAILY : FREE_DAILY;
