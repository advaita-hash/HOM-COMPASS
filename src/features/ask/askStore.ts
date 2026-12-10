import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { persistedObject, safeStorage } from '../../lib/safeStorage';

/**
 * Free requests a day on this device, shared by Ask the books and Rubrics from old
 * text (the server counts the same allowance per account or network).
 */
export const FREE_DAILY = 2;

// the server's day (UTC), so this counter refills when the server's does
const today = () => new Date().toISOString().slice(0, 10);

interface AskState {
  /** UTC date of `used`. */
  day: string;
  /** Free requests used on `day`. */
  used: number;
  countFreeQuestion: () => void;
  /** The server said today's allowance is used up. */
  exhaust: () => void;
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
      exhaust: () => set({ day: today(), used: FREE_DAILY }),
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

/** Free requests left today. */
export const freeLeft = (s: Pick<AskState, 'day' | 'used'>) => Math.max(0, FREE_DAILY - (s.day === today() ? s.used : 0));
