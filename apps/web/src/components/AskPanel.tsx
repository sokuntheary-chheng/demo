'use client';

import { useState } from 'react';
import { api, ApiRequestError } from '../lib/api';
import { parseRichText } from '../lib/richtext';
import type { Site } from '../lib/sites';
import type { ExplainResult } from '../lib/types';
import { Badge, EmptyState, ErrorBox, Section, Spinner } from './ui';

interface Props {
  scope: Site[];
}

const SUGGESTIONS = ['Why does Site A score that way?', 'Why is Site A better than Site B?', 'Why is competition low?', 'Who are the competitors?', 'What if population mattered more?', 'How reliable is this data?'];

type State = { status: 'idle' } | { status: 'loading' } | { status: 'ready'; data: ExplainResult; question: string } | { status: 'error'; message: string };

export default function AskPanel({ scope }: Props) {
  const [question, setQuestion] = useState('');
  const [state, setState] = useState<State>({ status: 'idle' });
  const ids = scope.flatMap((s) => (s.result ? [s.result.id] : []));

  async function ask(q: string) {
    const text = q.trim();
    if (!text || !ids.length) return;
    setState({ status: 'loading' });
    try {
      setState({ status: 'ready', data: await api.explain(ids, text), question: text });
    } catch (e) {
      setState({ status: 'error', message: e instanceof ApiRequestError ? e.message : 'The question could not be answered.' });
    }
  }

  return (
    <div className="space-y-3">
      <Section title="Ask why">
        {!ids.length ? (
          <EmptyState title="Score a point first">The assistant explains stored analyses. Drop a pin and come back.</EmptyState>
        ) : (
          <>
            <p className="text-ink-soft">
              Asking about: {scope.map((s, i) => `Site ${'ABCD'[i]} = pin ${s.letter}`).join(', ')}.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void ask(question);
              }}
              className="mt-3"
            >
              <label htmlFor="question" className="mb-1 block text-xs font-semibold text-ink-soft">Your question</label>
              <textarea id="question" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={500} rows={2} placeholder="Why is Site A better than Site B?" className="w-full rounded-lg border border-line px-3 py-2" />
              <button type="submit" disabled={state.status === 'loading' || !question.trim()} className="mt-2 rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-dark disabled:opacity-60">
                Ask
              </button>
            </form>
            <ul className="mt-3 flex flex-wrap gap-2" aria-label="Suggested questions">
              {SUGGESTIONS.map((s) => (
                <li key={s}>
                  <button type="button" onClick={() => { setQuestion(s); void ask(s); }} className="rounded-full border border-line bg-white px-3 py-1 text-xs hover:bg-brand-soft">
                    {s}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </Section>

      {state.status === 'loading' && <Spinner label="Reading the stored analyses…" />}
      {state.status === 'error' && <ErrorBox message={state.message} onRetry={() => void ask(question)} />}
      {state.status === 'ready' && (
        <Section title="Answer" aside={<Badge tone={state.data.provider === 'llm' ? 'amber' : 'teal'}>{state.data.provider === 'llm' ? 'Language model, checked' : 'Rule-based, no language model'}</Badge>}>
          <p className="mb-2 text-xs text-muted">You asked: {state.question}</p>
          <div className="space-y-1" aria-live="polite">
            {parseRichText(state.data.answer).map((b, i) => (
              <p key={i} className={b.kind === 'li' ? 'ml-4 list-item list-disc' : ''}>
                {b.inlines.map((t, j) => (t.bold ? <strong key={j}>{t.text}</strong> : <span key={j}>{t.text}</span>))}
              </p>
            ))}
          </div>
          {state.data.fallback && <p className="mt-2 text-xs text-amber">The language model’s answer was rejected ({state.data.fallback.reason}), so this is the rule-based answer.</p>}
          <details className="mt-3 text-xs text-ink-soft">
            <summary className="cursor-pointer font-semibold">Fields this answer cites ({state.data.citedFields.length})</summary>
            {state.data.citedFields.length ? (
              <ul className="mt-1 flex flex-wrap gap-1">
                {state.data.citedFields.map((f) => (
                  <li key={f}><code className="rounded bg-canvas px-1.5 py-0.5">{f}</code></li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-muted">None: this reply uses no stored numbers.</p>
            )}
          </details>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-muted">
            {state.data.caveats.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}
