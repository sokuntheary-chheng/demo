'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, coverageApi, dashboardApi, notificationsApi, resultsApi, runsActionsApi, runsApi } from './api';

export const keys = {
  runs: ['runs'] as const,
  run: (id: string) => ['run', id] as const,
  areas: ['areas'] as const,
  businesses: ['businesses'] as const,
  types: ['business-types'] as const,
};

export function useBusinessTypes() {
  return useQuery({ queryKey: keys.types, queryFn: api.businessTypes, staleTime: 5 * 60_000 });
}

export function useAreas() {
  return useQuery({ queryKey: keys.areas, queryFn: runsApi.areas, staleTime: 60 * 60_000 });
}

export function useBusinesses() {
  return useQuery({ queryKey: keys.businesses, queryFn: runsApi.businesses });
}

export function useRuns(params: { status?: string; q?: string; sort?: string; businessTypeId?: string } = {}) {
  return useQuery({ queryKey: [...keys.runs, params], queryFn: () => runsApi.list(params) });
}

export function useRun(id: string) {
  return useQuery({ queryKey: keys.run(id), queryFn: () => runsApi.get(id) });
}

export function useCreateRun() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: runsApi.create,
    onSuccess: (run) => {
      client.setQueryData(keys.run(run.id), run);
      void client.invalidateQueries({ queryKey: keys.runs });
      void client.invalidateQueries({ queryKey: keys.businesses });
    },
  });
}

export function useUpdateRun(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: Parameters<typeof runsApi.update>[1]) => runsApi.update(id, body),
    onSuccess: (run) => {
      client.setQueryData(keys.run(id), run);
      void client.invalidateQueries({ queryKey: keys.runs });
    },
  });
}

export function useDeleteRun() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: runsApi.remove,
    onSuccess: (_data, id) => {
      client.removeQueries({ queryKey: keys.run(id) });
      void client.invalidateQueries({ queryKey: keys.runs });
    },
  });
}

export function useCoverage(params: { districtId?: string; businessTypeId?: string }) {
  return useQuery({
    queryKey: ['coverage', params],
    queryFn: () => coverageApi.coverage(params),
    staleTime: 5 * 60_000,
  });
}

export function useCandidatePreview(params: { districtId?: string }) {
  return useQuery({
    queryKey: ['candidates', params],
    queryFn: () => coverageApi.candidates(params),
    staleTime: 10 * 60_000,
  });
}

export function useWaitlist() {
  return useQuery({ queryKey: ['waitlist'], queryFn: coverageApi.waitlist });
}

export function useWaitlistToggle() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ cityCode, joined }: { cityCode: string; joined: boolean }) => {
      if (joined) await coverageApi.leaveWaitlist(cityCode);
      else await coverageApi.joinWaitlist(cityCode);
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['waitlist'] }),
  });
}

const ACTIVE = ['queued', 'running'];

/** Reloads a run every two seconds while it is queued or running, so the progress screen stays live. */
export function useRunLive(id: string) {
  return useQuery({
    queryKey: keys.run(id),
    queryFn: () => runsApi.get(id),
    refetchInterval: (query) => (query.state.data && ACTIVE.includes(query.state.data.status) ? 2000 : false),
  });
}

export function useRunResults(id: string, enabled: boolean) {
  return useQuery({ queryKey: ['run-results', id], queryFn: () => runsActionsApi.results(id), enabled });
}

export function useGenerateRun() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: runsActionsApi.generate,
    onSuccess: (run) => {
      client.setQueryData(keys.run(run.id), run);
      void client.invalidateQueries({ queryKey: keys.runs });
    },
  });
}

export function useCancelRun() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: runsActionsApi.cancel,
    onSuccess: (run) => {
      client.setQueryData(keys.run(run.id), run);
      void client.invalidateQueries({ queryKey: keys.runs });
    },
  });
}

export function useDuplicateRun() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: runsActionsApi.duplicate,
    onSuccess: () => client.invalidateQueries({ queryKey: keys.runs }),
  });
}

export function useNotifications() {
  return useQuery({ queryKey: ['notifications'], queryFn: notificationsApi.list });
}

export function useUnreadCount() {
  return useQuery({
    queryKey: ['notifications-unread'],
    queryFn: notificationsApi.unread,
    refetchInterval: 30_000,
    staleTime: 15_000,
  });
}

export function useMarkRead() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (ids?: string[]) => notificationsApi.markRead(ids),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['notifications'] });
      void client.invalidateQueries({ queryKey: ['notifications-unread'] });
    },
  });
}

export function useRunsSummary() {
  return useQuery({ queryKey: [...keys.runs, 'summary'], queryFn: dashboardApi.summary, refetchInterval: 15_000 });
}

function useRunAction(fn: (id: string) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => client.invalidateQueries({ queryKey: keys.runs }),
  });
}

export const useArchiveRun = () => useRunAction(dashboardApi.archive);
export const useRestoreRun = () => useRunAction(dashboardApi.restore);

export function useRerunRun() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: dashboardApi.rerun,
    onSuccess: () => client.invalidateQueries({ queryKey: keys.runs }),
  });
}

export function useEvaluate() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: dashboardApi.evaluate,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.runs });
      void client.invalidateQueries({ queryKey: keys.businesses });
    },
  });
}

export function useAnalysis(id: string | undefined) {
  return useQuery({
    queryKey: ['analysis', id],
    queryFn: () => dashboardApi.analysis(id as string),
    enabled: !!id,
    staleTime: 5 * 60_000,
  });
}

export function useRunCells(id: string, enabled: boolean) {
  return useQuery({
    queryKey: ['run-cells', id],
    queryFn: () => resultsApi.cells(id),
    enabled,
    staleTime: 10 * 60_000,
  });
}

export function useOpenDetails(runId: string) {
  return useMutation({ mutationFn: (cellIndex: number) => resultsApi.details(runId, cellIndex) });
}

export function useCatchments(analysisId: string | undefined) {
  return useQuery({
    queryKey: ['catchments', analysisId],
    queryFn: () => resultsApi.catchments(analysisId as string),
    enabled: !!analysisId,
    staleTime: 10 * 60_000,
  });
}

export function useSavedSite(analysisId: string | undefined) {
  return useQuery({
    queryKey: ['saved-site', analysisId],
    queryFn: () => resultsApi.saved(analysisId as string),
    enabled: !!analysisId,
  });
}

export function useSaveSite(analysisId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: { note: string } | null) =>
      input
        ? resultsApi.save(analysisId, input.note)
        : resultsApi.unsave(analysisId).then(() => ({ saved: false, note: null })),
    onSuccess: (view) => client.setQueryData(['saved-site', analysisId], view),
  });
}
