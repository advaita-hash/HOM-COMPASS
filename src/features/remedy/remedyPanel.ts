import { create } from 'zustand';

// The remedy open in the side panel (RemedyPanel.tsx), opened from a RemedyLink.

interface RemedyPanelState {
  /** Repertory name shown in the panel; null when it is closed. */
  name: string | null;
  /** What had focus when the panel opened, to give it back on close. */
  opener: HTMLElement | null;
  open: (name: string, opener?: HTMLElement | null) => void;
  close: () => void;
}

export const useRemedyPanel = create<RemedyPanelState>()((set, get) => ({
  name: null,
  opener: null,
  // a link inside the panel keeps the page's opener, so closing returns to the page
  open: (name, opener) =>
    set({ name, opener: get().name && opener?.closest('[data-remedy-panel]') ? get().opener : opener ?? null }),
  close: () => {
    const { opener } = get();
    set({ name: null, opener: null });
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  },
}));

export const remedyPagePath = (name: string) => `/remedy/${encodeURIComponent(name)}`;
