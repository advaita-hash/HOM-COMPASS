import { useQuery } from '@tanstack/react-query';
import { commonRoom } from '../../lib/commonRoom';
import type { TextbookTerms } from './textbookLink';
import type { Textbook } from './types';

/**
 * Course textbooks, kept in Common Room's private "textbooks" storage. Only members of
 * the 2nd and 3rd year groups can read them (Common Room's is_textbook_reader()).
 */
export const TEXTBOOKS = [
  { id: 'pathology', label: 'Pathology', title: 'Textbook of Pathology', author: 'Harsh Mohan' },
  { id: 'microbiology', label: 'Microbiology', title: 'Textbook of Microbiology', author: 'Ananthanarayan and Paniker' },
];

/** One textbook, downloaded once per visit by an account that may read it. */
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

export const useTextbook = (id: string, allowed: boolean) => useQuery(textbookQuery(id, allowed));

/** Whether the signed-in account may read the textbooks (undefined data while signed out). */
export const useTextbookAccess = (userId: string | undefined) =>
  useQuery({
    queryKey: ['textbook-access', userId],
    enabled: !!userId,
    staleTime: 0, // checked on each visit, so joining a group works without a reload
    queryFn: async () => {
      const { data, error } = await commonRoom.rpc('is_textbook_reader');
      if (error) throw error;
      return data === true;
    },
  });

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
