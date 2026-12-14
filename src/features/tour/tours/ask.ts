import { FREE_DAILY, FREE_PREMIUM_DAILY } from '../../ask/freeDaily';
import { FREE_PREMIUM_LAST_DAY, freePremiumNow } from '../../../lib/freePremium';
import type { Tour } from '../types';

// the plan step reads the free-Premium offer while it runs
const PLAN_TITLE = freePremiumNow() ? 'Premium, free for now' : 'Your daily requests';
const PLAN_BODY = freePremiumNow()
  ? `Until ${FREE_PREMIUM_LAST_DAY}, everyone gets Premium free: answers from all four books and the most capable assistant, ${FREE_PREMIUM_DAILY} requests a day (unlimited with Common Room Premium).`
  : `Answers use Allen and Tyler, ${FREE_DAILY} requests a day, shared with Rubrics from old text.`;

// The plan line, the question box, then the sources list (shown once an
// answer has cited something; a centred card explains it before then).
export default {
  id: 'ask',
  title: 'Ask the books',
  summary: 'Ask a question and an AI assistant answers from the reference books, with links to the lines it used.',
  route: '/ask',
  order: 25,
  version: 1,
  steps: [
    {
      id: 'plan',
      target: 'ask-plan',
      title: `${PLAN_TITLE}`,
      body: `${PLAN_BODY}`,
    },
    {
      id: 'question',
      target: 'ask-question',
      title: 'Your question',
      body: 'Name the remedies and the topic, like a short exam question. Comparisons come back as a table.',
      tip: 'Try: Compare Apis and Apocynum in dropsy.',
    },
    {
      id: 'sources',
      target: 'ask-sources',
      ifMissing: 'center',
      title: 'Sources',
      body: 'Each point in an answer has a small number. {Tap} a source to open that line in the book, highlighted.',
    },
  ],
} satisfies Tour;
