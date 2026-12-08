import { useQueries, useQuery } from '@tanstack/react-query';
import { commonRoom } from '../../lib/commonRoom';
import type { Textbook } from './types';

/** Course textbooks, kept in Common Room's private "textbooks" storage: only signed-in accounts can read them. */
export const TEXTBOOKS = [
  { id: 'pathology', label: 'Pathology', title: 'Textbook of Pathology', author: 'Harsh Mohan' },
  { id: 'microbiology', label: 'Microbiology', title: 'Textbook of Microbiology', author: 'Ananthanarayan and Paniker' },
];

/** One textbook, downloaded once per visit when someone is signed in. */
const textbookQuery = (id: string, enabled: boolean) => ({
  queryKey: ['textbook', id],
  enabled,
  staleTime: Infinity,
  gcTime: Infinity,
  queryFn: async () => {
    const { data, error } = await commonRoom.storage.from('textbooks').download(`${id}.json`);
    if (error) throw error;
    return JSON.parse(await data.text()) as Textbook;
  },
});

export const useTextbook = (id: string, signedIn: boolean) => useQuery(textbookQuery(id, signedIn));

/** Every textbook (undefined until each has loaded). */
export const useAllTextbooks = (enabled: boolean) =>
  useQueries({ queries: TEXTBOOKS.map((b) => textbookQuery(b.id, enabled)) }).map((q) => q.data);
