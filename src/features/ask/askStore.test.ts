import { describe, expect, it } from 'vitest';
import { freeLeft, useAsk } from './askStore';
import { FREE_DAILY, FREE_PREMIUM_DAILY } from './freeDaily';

describe('free daily allowance on this device', () => {
  it('counts requests on the server’s (UTC) day and takes the server’s word on the limit', () => {
    useAsk.setState({ day: '2000-01-01', used: 5 });
    expect(freeLeft(useAsk.getState(), FREE_DAILY)).toBe(FREE_DAILY); // an old day is a fresh allowance
    useAsk.getState().countFreeQuestion();
    expect(useAsk.getState().day).toBe(new Date().toISOString().slice(0, 10));
    expect(freeLeft(useAsk.getState(), FREE_DAILY)).toBe(FREE_DAILY - 1);
    useAsk.getState().exhaust(FREE_DAILY);
    expect(freeLeft(useAsk.getState(), FREE_DAILY)).toBe(0);
  });

  it('uses the same count against the free-Premium allowance, and never runs out for members', () => {
    useAsk.setState({ day: new Date().toISOString().slice(0, 10), used: 2 });
    expect(freeLeft(useAsk.getState(), FREE_PREMIUM_DAILY)).toBe(FREE_PREMIUM_DAILY - 2);
    expect(freeLeft(useAsk.getState(), Infinity)).toBe(Infinity);
    useAsk.getState().exhaust(FREE_PREMIUM_DAILY);
    expect(freeLeft(useAsk.getState(), FREE_PREMIUM_DAILY)).toBe(0);
  });
});
