import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import { type CompactKent, type RubricHit, searchRubrics, verbatimRubric } from '../src/features/rubrics/searchRubrics';
import { dailyLimit } from '../src/features/ask/freeDaily';
import { clientIp, commonRoomUser, json, takeFreeQuestion, tierOf } from './_tier';

// ---------------------------------------------------------------------------
// "Rubrics from old text": turns 19th-century symptom text into rubrics of the
// app's Kent repertory. Claude splits the text into single symptoms and finds
// each rubric with a search tool over the real repertory; only rubrics found
// there, by id and exact text, are returned. Vercel function:
// POST /api/rubrics {text}, optional `Authorization: Bearer <Common Room token>`.
//
//   free     Claude Haiku 5.5 · FREE_DAILY a day (src/features/ask/freeDaily.ts)
//   premium  Claude Opus 5.5  · Common Room Premium
//            (everyone during the free-Premium offer, FREE_PREMIUM_DAILY a day)
//
// Response: {tier, rubrics: [{phrase, meaning, id, rubric, remedies, reason}],
// unmatched: [phrase]} or {error}.
// ---------------------------------------------------------------------------

const MODELS = { free: 'claude-haiku-5-5', premium: 'claude-opus-5-5' } as const;
/** Search rounds at most, so a request stays inside the function's time limit. */
const MAX_ROUNDS = 6;
/** Time for all rounds, under the function's 60 s limit (vercel.json), so a slow request ends with an answer, not a cut-off. */
const TIME_LIMIT_MS = 50_000;

let kent: CompactKent | null = null;
const loadKent = () =>
  (kent ??= JSON.parse(fs.readFileSync(path.join(process.cwd(), 'public', 'repertory', 'kent.json'), 'utf8')) as CompactKent);

const SYSTEM = `You turn 19th-century medical English (Hahnemann, Kent, Clarke, Boericke, Allen) into rubrics of Kent's repertory (Repertorium Publicum edition).

Rules:
1. Split the text into single symptoms: location, sensation, modality (agg. / amel.) and concomitant. Never put two unrelated symptoms into one rubric.
2. Find rubrics only with search_repertory, and choose only rubrics it returned, with their id and text exactly as returned. Prefer the most specific rubric the text supports; if none exists, take the more general one.
3. Search with Kent's vocabulary: "pain" for an -algia, "lachrymation", "perspiration". Kent writes modalities as "motion, on agg." or "air, open, amel."; mind symptoms are in Mind; whole-body states and modalities are in Generalities.
4. In "meaning", give the old phrase's modern sense in plain words (e.g. cephalalgia = headache).
5. If no rubric fits a symptom, list its phrase in "unmatched".
This is a study aid: never advise on treating a patient.`;

const OUTPUT: Anthropic.Beta.BetaJSONOutputFormat = {
  type: 'json_schema',
  schema: {
    type: 'object',
    properties: {
      rubrics: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            phrase: { type: 'string', description: 'The words of the text this symptom comes from' },
            meaning: { type: 'string', description: 'Their modern sense in plain words' },
            id: { type: 'string', description: 'The rubric id search_repertory returned' },
            rubric: { type: 'string', description: 'The rubric text exactly as search_repertory returned it' },
            reason: { type: 'string', description: 'Why this rubric fits, in one short sentence' },
          },
          required: ['phrase', 'meaning', 'id', 'rubric', 'reason'],
          additionalProperties: false,
        },
      },
      unmatched: { type: 'array', items: { type: 'string' } },
    },
    required: ['rubrics', 'unmatched'],
    additionalProperties: false,
  },
};

function searchTool(chapters: string[]): Anthropic.Beta.BetaTool {
  return {
    name: 'search_repertory',
    description:
      "Search one chapter of Kent's repertory for rubrics containing every keyword, in any order. Plurals, British/American spellings and old/modern medical names also match. Returns up to 25 rubrics, general ones first, one per line as 'id | rubric | number of remedies'. Use few, short keywords; search again with fewer if nothing comes back.",
    strict: true,
    input_schema: {
      type: 'object',
      properties: {
        chapter: { type: 'string', enum: chapters },
        keywords: { type: 'array', items: { type: 'string' }, description: 'Words that must all appear in the rubric, e.g. ["pain", "occiput", "motion"]' },
      },
      required: ['chapter', 'keywords'],
      additionalProperties: false,
    },
  };
}

const runSearch = (input: { chapter: string; keywords: string[] }) => {
  const hits = searchRubrics(loadKent(), input.chapter, input.keywords);
  return hits.length ? hits.map((h) => `${h.id} | ${h.rubric} | ${h.remedies}`).join('\n') : 'No rubric in this chapter has all of these words. Try fewer or more general keywords.';
};

interface Answer {
  rubrics: { phrase: string; meaning: string; id: string; rubric: string; reason: string }[];
  unmatched: string[];
}

export async function POST(request: Request): Promise<Response> {
  let body: { text?: unknown };
  try {
    body = await request.json();
  } catch {
    return json(400, { error: 'bad-request' });
  }
  const text = typeof body.text === 'string' ? body.text.trim() : '';
  if (text.length < 3 || text.length > 1500) return json(400, { error: 'bad-text' });
  if (!process.env.ANTHROPIC_API_KEY) return json(503, { error: 'not-configured' });

  const token = /^Bearer (.+)$/.exec(request.headers.get('authorization') ?? '')?.[1];
  const user = token ? await commonRoomUser(token).catch(() => null) : null;
  const tier = tierOf(user?.premium);
  const limit = dailyLimit(user?.premium);
  if (limit < Infinity && !takeFreeQuestion(user ? `user:${user.id}` : `ip:${clientIp(request)}`, limit)) return json(429, { error: 'limit', tier });

  const book = loadKent();
  const client = new Anthropic({ maxRetries: 1 });
  const deadline = Date.now() + TIME_LIMIT_MS;
  const messages: Anthropic.Beta.BetaMessageParam[] = [{ role: 'user', content: `Turn this text into repertory rubrics:\n\n${text}` }];
  try {
    for (let round = 0; round < MAX_ROUNDS; round++) {
      const timeLeft = deadline - Date.now();
      if (timeLeft < 5_000) return json(200, { error: 'too-long', tier });
      const response = await client.beta.messages.create({
        model: MODELS[tier],
        max_tokens: 16000,
        system: SYSTEM,
        tools: [searchTool(book.chapters)],
        output_config: { effort: 'medium', format: OUTPUT },
        // Opus: if a safety classifier declines, the API retries on a fallback model in the same call
        ...(tier === 'premium' ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
        messages,
      }, { timeout: timeLeft, maxRetries: 0 }); // a retry would get a second full timeout and outlast the function
      if (response.stop_reason === 'refusal') return json(200, { error: 'refused', tier });
      if (response.stop_reason === 'tool_use') {
        // the whole reply goes back unchanged (thinking blocks included), then every result in one message
        messages.push({ role: 'assistant', content: response.content });
        const results: Anthropic.Beta.BetaToolResultBlockParam[] = response.content
          .filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
          .map((b) => {
            const input = b.input as { chapter?: unknown; keywords?: unknown };
            const ok = typeof input.chapter === 'string' && Array.isArray(input.keywords) && input.keywords.every((k) => typeof k === 'string');
            return ok
              ? { type: 'tool_result', tool_use_id: b.id, content: runSearch(input as { chapter: string; keywords: string[] }) }
              : { type: 'tool_result', tool_use_id: b.id, content: 'Invalid input: give a chapter and a list of keywords.', is_error: true };
          });
        messages.push({ role: 'user', content: results });
        continue;
      }
      if (response.stop_reason === 'max_tokens') return json(200, { error: 'failed', tier });
      const reply = response.content.find((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')?.text ?? '';
      const answer = JSON.parse(reply) as Answer;
      // keep only rubrics that exist in the repertory by id and exact text
      const rubrics = answer.rubrics.flatMap((r) => {
        const hit: RubricHit | null = verbatimRubric(book, r.id, r.rubric);
        return hit ? [{ phrase: r.phrase, meaning: r.meaning, reason: r.reason, ...hit }] : [];
      });
      const dropped = answer.rubrics.filter((r) => !verbatimRubric(book, r.id, r.rubric)).map((r) => r.phrase);
      return json(200, { tier, rubrics, unmatched: [...answer.unmatched, ...dropped] });
    }
    return json(200, { error: 'too-long', tier });
  } catch (err) {
    if (err instanceof Anthropic.APIConnectionTimeoutError) return json(200, { error: 'too-long', tier });
    console.error('rubrics failed', err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : err);
    return json(err instanceof Anthropic.RateLimitError ? 503 : 500, { error: err instanceof Anthropic.RateLimitError ? 'busy' : 'failed', tier });
  }
}
