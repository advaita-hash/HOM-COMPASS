import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistedObject, safeStorage } from '../../lib/safeStorage';
// counted here on the device; the server counts the same allowance per account or network

// the server's day (UTC), so this counter refills when the server's does
const today = () => new Date().toISOString().slice(0, 10);

interface AskState {
  /** UTC date of `used`. */
  day: string;
  /** Free requests used on `day`. */
  used: number;
  countFreeQuestion: () => void;
  /** The server said today's allowance (`limit`) is used up. */
  exhaust: (limit: number) => void;
}

export const useAsk = create<AskState>()(
  persist(
    (set, get) => ({
      day: today(),
      used: 0,
      countFreeQuestion: () => {
        const d = today();
        set({ day: d, used: get().day === d ? get().used + 1 : 1 });
      },
      exhaust: (limit) => set({ day: today(), used: limit }),
    }),
    {
      name: 'hom-compass.ask',
      storage: safeStorage(),
      merge: (persisted, current) => {
        const p = persistedObject(persisted);
        return {
          ...current,
          day: typeof p.day === 'string' ? p.day : current.day,
          used: typeof p.used === 'number' ? p.used : 0,
        };
      },
    },
  ),
);

/** Requests left today of `limit` (dailyLimit in ./freeDaily). */
export const freeLeft = (s: Pick<AskState, 'day' | 'used'>, limit: number) => Math.max(0, limit - (s.day === today() ? s.used : 0));
