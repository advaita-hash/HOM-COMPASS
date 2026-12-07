import { useQuery } from '@tanstack/react-query';
import { commonRoom } from '../../lib/commonRoom';
import type { Textbook } from './types';

/** Course textbooks, kept in Common Room's private "textbooks" storage: only signed-in accounts can read them. */
export const TEXTBOOKS = [{ id: 'pathology', title: 'Textbook of Pathology', author: 'Harsh Mohan' }];

/** One textbook, downloaded once per visit when someone is signed in. */
export function useTextbook(id: string, signedIn: boolean) {
  return useQuery({
    queryKey: ['textbook', id],
    enabled: signedIn,
    staleTime: Infinity,
    gcTime: Infinity,
    queryFn: async () => {
      const { data, error } = await commonRoom.storage.from('textbooks').download(`${id}.json`);
      if (error) throw error;
      return JSON.parse(await data.text()) as Textbook;
    },
  });
}
