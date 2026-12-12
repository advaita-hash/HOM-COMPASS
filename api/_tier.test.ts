import { describe, expect, it } from 'vitest';
import { FREE_PREMIUM_ENDS, freePremiumNow } from '../src/lib/freePremium';
import { tierOf } from './_tier';

// PICT model (pairwise; both endpoints call tierOf, so Endpoint pairs with every value):
//   Time:     BeforeEnd, LastMinute, AtEnd, AfterEnd
//   Account:  SignedOut, SignedInFree, CommonRoomPremium, PremiumCheckFails
//   Endpoint: Ask, Rubrics
//   IF [Account] = "SignedOut" THEN premium is undefined (no user)
// Expected: Premium while the offer runs, or for Common Room Premium members; else Free.
const T = {
  BeforeEnd: Date.parse('2026-12-12T09:00:00+05:30'),
  LastMinute: FREE_PREMIUM_ENDS - 60_000, // 8 Jan, 23:59 India time
  AtEnd: FREE_PREMIUM_ENDS, // 9 Jan, 00:00 India time: the offer is over
  AfterEnd: Date.parse('2027-02-01T12:00:00+05:30'),
};
const A = { SignedOut: undefined, SignedInFree: false, CommonRoomPremium: true, PremiumCheckFails: false };
const cases: [keyof typeof T, keyof typeof A, 'Ask' | 'Rubrics', 'free' | 'premium'][] = [
  ['BeforeEnd', 'SignedOut', 'Ask', 'premium'],
  ['BeforeEnd', 'SignedInFree', 'Rubrics', 'premium'],
  ['BeforeEnd', 'CommonRoomPremium', 'Ask', 'premium'],
  ['BeforeEnd', 'PremiumCheckFails', 'Rubrics', 'premium'],
  ['LastMinute', 'SignedOut', 'Rubrics', 'premium'],
  ['LastMinute', 'SignedInFree', 'Ask', 'premium'],
  ['LastMinute', 'CommonRoomPremium', 'Rubrics', 'premium'],
  ['LastMinute', 'PremiumCheckFails', 'Ask', 'premium'],
  ['AtEnd', 'SignedOut', 'Ask', 'free'],
  ['AtEnd', 'SignedInFree', 'Rubrics', 'free'],
  ['AtEnd', 'CommonRoomPremium', 'Ask', 'premium'],
  ['AtEnd', 'PremiumCheckFails', 'Rubrics', 'free'],
  ['AfterEnd', 'SignedOut', 'Rubrics', 'free'],
  ['AfterEnd', 'SignedInFree', 'Ask', 'free'],
  ['AfterEnd', 'CommonRoomPremium', 'Rubrics', 'premium'],
  ['AfterEnd', 'PremiumCheckFails', 'Ask', 'free'],
];

describe('free Premium for 4 weeks', () => {
  it.each(cases)('%s, %s, %s → %s', (time, account, _endpoint, expected) => {
    expect(tierOf(A[account], T[time])).toBe(expected);
  });

  it('ends exactly 4 weeks after it starts', () => {
    expect(FREE_PREMIUM_ENDS - Date.parse('2026-12-12T00:00:00+05:30')).toBe(28 * 24 * 3600_000);
    expect(freePremiumNow(T.LastMinute)).toBe(true);
    expect(freePremiumNow(T.AtEnd)).toBe(false);
  });
});
