'use client';

import { useTranslations } from 'next-intl';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { khanByCode, searchGazetteer, type GazetteerHit } from '../../lib/gazetteer';
import { useKhans, usePlaceSearch } from '../../lib/queries';
import type { PlaceHit } from '../../lib/types';

export interface FoundPlace {
  lng: number;
  lat: number;
  label: string;
}

interface Props {
  khan: string | null;
  onKhan: (code: string | null) => void;
  onPlace: (place: FoundPlace | null) => void;
  hasPlace: boolean;
}

type Option =
  | { id: string; kind: 'area'; hit: GazetteerHit; label: string; detail: string }
  | { id: string; kind: 'place'; place: PlaceHit; label: string; detail: string };

/** Moves the map to a khan, a sangkat's khan or a mapped place. It never changes a score. */
export default function MapFinder({ khan, onKhan, onPlace, hasPlace }: Props) {
  const t = useTranslations('Results.finder');
  const khans = useKhans();
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const places = usePlaceSearch(debounced);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(text), 250);
    return () => window.clearTimeout(timer);
  }, [text]);

  const khanItems = useMemo(
    () =>
      (khans.data?.features ?? [])
        .map((f) => ({ code: String(f.properties?.code ?? ''), name: String(f.properties?.name ?? '') }))
        .filter((k) => k.code)
        .sort((a, b) => a.name.localeCompare(b.name)),
    [khans.data],
  );

  const options: Option[] = useMemo(() => {
    const out: Option[] = [];
    searchGazetteer(text).forEach((hit, i) => {
      if (hit.kind === 'khan') {
        out.push({ id: `area-${i}`, kind: 'area', hit, label: `${hit.khan.km} · ${hit.khan.en}`, detail: t('khan') });
      } else {
        out.push({
          id: `area-${i}`,
          kind: 'area',
          hit,
          label: `${hit.sangkat.km} · ${hit.sangkat.en}`,
          detail: t('sangkatIn', { khan: `${hit.khan.km} · ${hit.khan.en}` }),
        });
      }
    });
    if (debounced.trim() === text.trim()) {
      (places.data?.items ?? []).forEach((p, i) =>
        out.push({
          id: `place-${i}`,
          kind: 'place',
          place: p,
          label: p.name,
          detail: [p.category, p.subcategory].filter(Boolean).join(' · ') || t('place'),
        }),
      );
    }
    return out;
  }, [text, debounced, places.data, t]);

  useEffect(() => setActive(0), [text]);

  const searching = text.trim().length >= 2 && (debounced.trim() !== text.trim() || places.isFetching);
  const noMatch = text.trim().length >= 1 && !searching && options.length === 0;

  function choose(option: Option) {
    setOpen(false);
    if (option.kind === 'area') {
      onKhan(option.hit.khan.code);
      onPlace(null);
      setText(option.label);
      return;
    }
    onPlace({ lng: option.place.lng, lat: option.place.lat, label: option.place.name });
    setText(option.place.name);
  }

  function clear() {
    setText('');
    setDebounced('');
    setOpen(false);
    onPlace(null);
    input.current?.focus();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'ArrowDown' && options.length) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % options.length);
    } else if (e.key === 'ArrowUp' && options.length) {
      e.preventDefault();
      setActive((i) => (i - 1 + options.length) % options.length);
    } else if (e.key === 'Enter' && open && options[active]) {
      e.preventDefault();
      choose(options[active]);
    } else if (e.key === 'Escape' && open) {
      e.preventDefault();
      setOpen(false);
    }
  }

  const showList = open && text.trim().length >= 1 && (options.length > 0 || searching || noMatch);

  return (
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:grid-cols-1 2xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="relative">
        <label htmlFor={`${listId}-search`} className="sr-only">
          {t('searchLabel')}
        </label>
        <input
          ref={input}
          id={`${listId}-search`}
          type="search"
          role="combobox"
          aria-expanded={showList}
          aria-controls={`${listId}-list`}
          aria-autocomplete="list"
          aria-activedescendant={showList && options[active] ? `${listId}-${options[active].id}` : undefined}
          value={text}
          placeholder={t('placeholder')}
          autoComplete="off"
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => window.setTimeout(() => setOpen(false), 120)}
          onKeyDown={onKeyDown}
          className="w-full rounded-lg border border-line bg-surface px-3 py-2 pr-9 text-sm [&::-webkit-search-cancel-button]:hidden"
        />
        {(text || hasPlace) && (
          <button
            type="button"
            onClick={clear}
            aria-label={t('clear')}
            className="absolute right-1.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-md text-muted hover:bg-brand-soft"
          >
            <span aria-hidden>×</span>
          </button>
        )}
        {showList && (
          <ul
            id={`${listId}-list`}
            role="listbox"
            aria-label={t('results')}
            className="absolute left-0 right-0 top-full z-[1100] mt-1 max-h-72 overflow-y-auto rounded-lg border border-line bg-surface p-1 shadow-lg"
          >
            {options.map((o, i) => (
              <li
                key={o.id}
                id={`${listId}-${o.id}`}
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => {
                  e.preventDefault();
                  choose(o);
                }}
                onMouseEnter={() => setActive(i)}
                className={`cursor-pointer rounded-md px-3 py-1.5 text-sm ${i === active ? 'bg-brand-soft' : ''}`}
              >
                <span className="block truncate font-medium">{o.label}</span>
                <span className="block truncate text-xs text-muted">{o.detail}</span>
              </li>
            ))}
            {searching && <li className="px-3 py-1.5 text-sm text-muted">{t('searching')}</li>}
            {noMatch && (
              <li className="px-3 py-1.5 text-sm text-muted">
                {t('noResults')} {t('hintEnglish')}
              </li>
            )}
          </ul>
        )}
      </div>

      <label className="block">
        <span className="sr-only">{t('districtLabel')}</span>
        <select
          value={khan ?? ''}
          disabled={khanItems.length === 0}
          onChange={(e) => {
            onKhan(e.target.value || null);
            onPlace(null);
            setText('');
          }}
          className="w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm"
        >
          <option value="">{t('allDistricts')}</option>
          {khanItems.map((k) => {
            const g = khanByCode(k.code);
            return (
              <option key={k.code} value={k.code}>
                {g ? `${g.en} (${g.km})` : k.name}
              </option>
            );
          })}
        </select>
      </label>
    </div>
  );
}
