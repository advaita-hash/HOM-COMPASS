import { describe, expect, it } from 'vitest';
import { FREE_DAILY, freeLeft, useAsk } from './askStore';

describe('free daily allowance on this device', () => {
  it('counts requests on the server’s (UTC) day and takes the server’s word on the limit', () => {
    useAsk.setState({ day: '2000-01-01', used: 5 });
    expect(freeLeft(useAsk.getState())).toBe(FREE_DAILY); // an old day is a fresh allowance
    useAsk.getState().countFreeQuestion();
    expect(useAsk.getState().day).toBe(new Date().toISOString().slice(0, 10));
    expect(freeLeft(useAsk.getState())).toBe(FREE_DAILY - 1);
    useAsk.getState().exhaust();
    expect(freeLeft(useAsk.getState())).toBe(0);
  });
});
