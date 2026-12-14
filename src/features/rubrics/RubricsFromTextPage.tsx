import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Crown, ListTree, Loader2, Plus } from 'lucide-react';
import { COMMON_ROOM_URL, PREMIUM_ON_SALE } from '../../lib/commonRoom';
import { FREE_PREMIUM_LAST_DAY, freePremiumNow } from '../../lib/freePremium';
import CommonRoomSignIn from '../notes/CommonRoomSignIn';
import { useCommonRoomProfile, useCommonRoomSession } from '../notes/useCommonRoom';
import { freeLeft, useAsk } from '../ask/askStore';
import { dailyLimit } from '../ask/freeDaily';
import { useRepertorySelection } from '../repertory/repertoryData';
import { useWorksheet } from '../repertory/worksheetStore';

interface Found {
  phrase: string;
  meaning: string;
  id: string;
  rubric: string;
  remedies: number;
  reason: string;
}

const EXAMPLE =
  'Violent cephalalgia in the occiput, aggravated by the slightest motion, accompanied by profuse lachrymation and great melancholia.';

const MESSAGES: Record<string, string> = {
  limit: `You’ve used today’s requests (Rubrics from old text and Ask the books share them). They come back tomorrow (midnight UTC).`,
  'not-configured': 'The assistant isn’t switched on yet. Please try again later.',
  'bad-text': 'Please paste 3 to 1,500 characters of text.',
  refused: 'The assistant couldn’t help with this text. Try rewording it.',
  'too-long': 'This text took too long to match. Try a shorter passage.',
  busy: 'The assistant is busy right now. Please try again in a minute.',
  failed: 'Something went wrong. Please try again.',
  network: 'Couldn’t reach the assistant. Check your connection and try again.',
};

/** "Head, pain, occiput, motion" → the Repertory screen searching that rubric in its chapter. */
function repertoryLink(rubric: string) {
  const [chapter, ...rest] = rubric.split(', ');
  return `/repertory?${new URLSearchParams({ chapter, q: rest.join(', ') })}`;
}

function AddToCase({ id }: { id: string }) {
  const has = useWorksheet((s) => s.items.some((i) => i.rubricId === id));
  const add = useWorksheet((s) => s.add);
  return (
    <button type="button" className="btn-secondary text-xs" disabled={has} onClick={() => add(id)}>
      {has ? <Check className="h-4 w-4" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />}
      {has ? 'In case' : 'Add to case'}
    </button>
  );
}

/** Paste 19th-century symptom text; get rubrics of the Kent repertory, each checked against it. */
export default function RubricsFromTextPage() {
  const session = useCommonRoomSession();
  const profile = useCommonRoomProfile(session?.user.id);
  // Common Room Premium, or everyone during the free-Premium offer
  const member = profile.data?.premium === true;
  const premium = member || freePremiumNow();
  // members are unlimited; everyone else counts today's requests
  const limit = dailyLimit(member);
  const left = useAsk((s) => freeLeft(s, limit));
  // rubric ids belong to the full Kent repertory; the case can only take them while it is chosen
  const kentChosen = useRepertorySelection((s) => s.id) === 'kent';
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ rubrics: Found[]; unmatched: string[] } | null>(null);
  const [unlockOpen, setUnlockOpen] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    if (left <= 0) return setError('limit');
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const res = await fetch('/api/rubrics', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(session ? { authorization: `Bearer ${session.access_token}` } : {}) },
        body: JSON.stringify({ text: text.trim() }),
      });
      const data = (await res.json().catch(() => ({ error: 'failed' }))) as { error?: string; tier?: string; rubrics?: Found[]; unmatched?: string[] };
      // every counted reply but 'limit' used one of the day's requests on the server (a reply with no tier never reached the count)
      if (data.tier && !member) {
        if (data.error === 'limit') useAsk.getState().exhaust(limit);
        else useAsk.getState().countFreeQuestion();
      }
      if (data.error || !data.rubrics) setError(data.error ?? 'failed');
      else setResult({ rubrics: data.rubrics, unmatched: data.unmatched ?? [] });
    } catch {
      setError('network');
    }
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-3xl p-6 md:p-8">
      <header className="mb-4 flex items-center gap-3">
        <ListTree className="mt-1 h-6 w-6 shrink-0 self-start text-brand-600" aria-hidden />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-semibold text-slate-800">Rubrics from old text</h1>
          <p className="text-sm text-ink/70">
            Paste a symptom description in old medical English and get rubrics of the Kent repertory, one per symptom.
          </p>
        </div>
      </header>

      <div className="card mb-4 flex flex-wrap items-center gap-x-3 gap-y-2 p-3 text-sm">
        {premium ? (
          <span className="inline-flex items-center gap-2 font-medium text-ink/90">
            <Crown className="h-4 w-4 shrink-0 text-amber-600" aria-hidden /> Premium · the most capable assistant
            {member ? ', unlimited' : <> · free for everyone until {FREE_PREMIUM_LAST_DAY} · {left} of {limit} requests left today, shared with Ask the books</>}
          </span>
        ) : (
          <>
            <span className="text-ink/80">
              <span className="font-medium text-ink/90">Free</span> · {left} of {limit} free requests left today, shared with Ask the books
            </span>
            {PREMIUM_ON_SALE && (
              <button type="button" className="tap ml-auto font-medium text-brand-700 hover:underline" aria-expanded={unlockOpen} onClick={() => setUnlockOpen((o) => !o)}>
                Get Premium
              </button>
            )}
          </>
        )}
        {!premium && PREMIUM_ON_SALE && unlockOpen && (
          <div className="w-full border-t border-ink/10 pt-3">
            {!session ? (
              <CommonRoomSignIn intro="Premium comes with Common Room Premium. Sign in with your Common Room account to use it." />
            ) : (
              <p className="text-sm text-ink/80">
                Premium comes with Common Room Premium: unlimited requests with the most capable assistant.{' '}
                <a className="font-medium text-brand-700 underline" href={COMMON_ROOM_URL} target="common-room" rel="noopener noreferrer">
                  Get Premium in Common Room
                </a>
              </p>
            )}
          </div>
        )}
      </div>

      <form onSubmit={submit} className="mb-6">
        <label htmlFor="old-text" className="mb-1 block text-sm font-medium text-ink/90">
          Text
        </label>
        <textarea
          id="old-text"
          rows={4}
          maxLength={1500}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`e.g. ${EXAMPLE}`}
          className="input w-full resize-y text-base"
        />
        <p className="mt-1 text-xs text-ink/70">
          Your text is sent to Anthropic’s Claude to match it. Don’t include a patient’s name or other identifying details.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ListTree className="h-4 w-4" aria-hidden />}
            {busy ? 'Finding rubrics…' : 'Find rubrics'}
          </button>
          <button type="button" className="btn-secondary text-xs" onClick={() => setText(EXAMPLE)}>
            Try an example
          </button>
        </div>
      </form>

      {error && (
        <p role="alert" className="mb-4 text-sm text-red-600">
          {MESSAGES[error] ?? MESSAGES.failed}
        </p>
      )}

      {result && (
        <section aria-live="polite">
          {result.rubrics.length === 0 ? (
            <p className="text-sm text-ink/70">No rubric of the repertory fits this text.</p>
          ) : (
            <ul className="space-y-3">
              {result.rubrics.map((r) => (
                <li key={r.id + r.phrase} className="card p-4">
                  <p className="text-xs text-ink/70">“{r.phrase}” · {r.meaning}</p>
                  <p className="mt-1 font-semibold text-ink/90">{r.rubric}</p>
                  <p className="mt-1 text-sm text-ink/70">
                    {r.remedies} {r.remedies === 1 ? 'remedy' : 'remedies'} · {r.reason}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {kentChosen && <AddToCase id={r.id} />}
                    <Link to={repertoryLink(r.rubric)} className="btn-secondary text-xs">
                      See in repertory
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
          {!kentChosen && result.rubrics.length > 0 && (
            <p className="mt-3 text-sm text-ink/70">To add these to a case, choose Repertorium Publicum on the Repertory screen.</p>
          )}
          {result.unmatched.length > 0 && (
            <p className="mt-3 text-sm text-ink/70">No rubric found for: {result.unmatched.join('; ')}.</p>
          )}
          <p className="mt-4 text-xs text-ink/70">
            Suggestions from an AI assistant, checked to exist in the repertory. A study aid: check each rubric yourself.
          </p>
        </section>
      )}
    </div>
  );
}
