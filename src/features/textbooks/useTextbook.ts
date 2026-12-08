import { useQuery } from '@tanstack/react-query';
import { commonRoom } from '../../lib/commonRoom';
import type { TextbookTerms } from './textbookLink';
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

/** The terms of the reference books that the textbooks cover (public/textbook-terms.json, ~30 KB). */
export const useTextbookTerms = () =>
  useQuery({
    queryKey: ['textbook-terms'],
    staleTime: Infinity,
    queryFn: async () => {
      const res = await fetch(`${import.meta.env.BASE_URL}textbook-terms.json`);
      if (!res.ok) throw new Error(`textbook-terms.json: ${res.status}`);
      return (await res.json()) as TextbookTerms;
    },
  });
