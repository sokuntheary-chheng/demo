'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { RunView } from '@where2open/contracts';
import { resultsApi, runsActionsApi } from './api';
import { useSavedSites } from './queries';

/**
 * Favorites hold sites, not runs. For a run, "favorite" means its best site
 * (or the evaluated location for an "Existing location" run).
 */
export function useRunFavorite(run: RunView) {
  const client = useQueryClient();
  const saved = useSavedSites();

  const isFavorite =
    saved.data?.some((s) => s.runId === run.id && (run.kind === 'evaluate' || s.rank === 1)) ?? false;

  const toggle = useMutation({
    mutationFn: async () => {
      const results = await client.fetchQuery({
        queryKey: ['run-results', run.id],
        queryFn: () => runsActionsApi.results(run.id),
        staleTime: 60_000,
      });
      const target = results.existing?.analysisId ?? results.sites[0]?.analysisId;
      if (!target) throw new Error('no_site');
      if (isFavorite) await resultsApi.unsave(target);
      else await resultsApi.save(target, '');
      return target;
    },
    onSuccess: (analysisId) => {
      void client.invalidateQueries({ queryKey: ['saved-sites'] });
      void client.invalidateQueries({ queryKey: ['saved-site', analysisId] });
    },
  });

  return { isFavorite, toggle };
}
