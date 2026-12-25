'use client';

import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  advisorApi,
  api,
  authApi,
  areasApi,
  billingApi,
  compareApi,
  coverageApi,
  dashboardApi,
  notificationsApi,
  reportsApi,
  resultsApi,
  runsActionsApi,
  runsApi,
  savedApi,
} from './api';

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

/** Moving an analysis in or out of the Trash also changes what favorites, reports and comparisons show. */
function useTrashAction(fn: (id: string) => Promise<unknown>) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (_data, id) => {
      client.removeQueries({ queryKey: keys.run(id) });
      for (const queryKey of [keys.runs, ['saved-sites'], ['reports'], ['my-comparisons']]) {
        void client.invalidateQueries({ queryKey });
      }
    },
  });
}

export const useDeleteRun = () => useTrashAction(runsApi.remove);
export const usePurgeRun = () => useTrashAction(runsApi.purge);
export const useUntrashRun = () => useTrashAction(runsApi.untrash);

export function useTrash() {
  return useQuery({ queryKey: [...keys.runs, 'trash'], queryFn: runsApi.trash });
}

export function useCoverage(params: { districtIds?: string; sangkatPcodes?: string; businessTypeId?: string }) {
  return useQuery({
    queryKey: ['coverage', params],
    queryFn: () => coverageApi.coverage(params),
    staleTime: 5 * 60_000,
  });
}

export function useCandidatePreview(params: { districtIds?: string; sangkatPcodes?: string }) {
  return useQuery({
    queryKey: ['candidates', params],
    queryFn: () => coverageApi.candidates(params),
    staleTime: 10 * 60_000,
  });
}

export function useDemoEnabled(): boolean {
  const query = useQuery({ queryKey: ['features'], queryFn: authApi.features, staleTime: 5 * 60_000 });
  return query.data?.demo === true;
}

/** The khan boundaries, with the code and name of each. They do not change while the dataset stays the same. */
export function useKhans(enabled = true) {
  return useQuery({
    queryKey: ['layer-khans'],
    queryFn: () => api.layer('khans', {}),
    enabled,
    staleTime: Infinity,
  });
}

/** Places in the open data whose name contains the text. Waits for two characters. */
export function usePlaceSearch(text: string) {
  const q = text.trim();
  return useQuery({
    queryKey: ['place-search', q],
    queryFn: ({ signal }) => api.placeSearch(q, signal),
    enabled: q.length >= 2,
    staleTime: 5 * 60_000,
  });
}

/** The demo accounts nobody is using, refreshed while the chooser is open so a freed account appears by itself. */
export function useDemoAccounts(open: boolean) {
  return useQuery({
    queryKey: ['demo-accounts'],
    queryFn: authApi.demoAccounts,
    enabled: open,
    staleTime: 0,
    refetchInterval: open ? 10_000 : false,
  });
}

/** Sign-up is offered only once the server says it can send the confirmation email (false while that is still unknown). */
export function useSignUpOpen(): boolean {
  const query = useQuery({ queryKey: ['features'], queryFn: authApi.features, staleTime: 5 * 60_000 });
  return query.data?.emailDelivery === 'enabled';
}

export function useEmailDisabled(): boolean {
  const query = useQuery({ queryKey: ['features'], queryFn: authApi.features, staleTime: 5 * 60_000 });
  return query.data?.emailDelivery === 'disabled';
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

export function useSubscription() {
  return useQuery({ queryKey: ['subscription'], queryFn: billingApi.subscription, staleTime: 60_000 });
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

export function useSangkats(businessType: string | undefined) {
  return useQuery({ queryKey: ['sangkats', businessType ?? null], queryFn: () => areasApi.sangkats(businessType), staleTime: 10 * 60_000 });
}

export function useKhanSummaries(businessType: string | undefined) {
  return useQuery({ queryKey: ['khan-summaries', businessType ?? null], queryFn: () => areasApi.khans(businessType), staleTime: 10 * 60_000 });
}

export function useSangkatDetail(pcode: string | undefined, businessType: string | undefined) {
  return useQuery({
    queryKey: ['sangkat', pcode, businessType ?? null],
    queryFn: () => areasApi.sangkat(pcode as string, businessType),
    enabled: !!pcode,
    staleTime: 10 * 60_000,
  });
}

export function useInsight(analysisId: string | undefined) {
  return useQuery({
    queryKey: ['insight', analysisId],
    queryFn: () => resultsApi.insight(analysisId as string),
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
    onSuccess: (view) => {
      client.setQueryData(['saved-site', analysisId], view);
      void client.invalidateQueries({ queryKey: ['saved-sites'] });
    },
  });
}

export function useComparisonPreview(ids: string[]) {
  return useQuery({
    queryKey: ['comparison-preview', ...ids],
    queryFn: () => compareApi.preview(ids),
    enabled: ids.length >= 2,
    staleTime: 60_000,
  });
}

export function useComparison(id: string) {
  return useQuery({ queryKey: ['comparison', id], queryFn: () => compareApi.get(id) });
}

export function useMyComparisons() {
  return useQuery({ queryKey: ['comparisons'], queryFn: compareApi.list });
}

export function useSaveComparison() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: compareApi.create,
    onSuccess: () => client.invalidateQueries({ queryKey: ['comparisons'] }),
  });
}

export function useUpdateComparison(id: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (body: { name?: string; preferredAnalysisId?: string | null }) => compareApi.update(id, body),
    onSuccess: (next) => {
      client.setQueryData(['comparison', id], next);
      void client.invalidateQueries({ queryKey: ['comparisons'] });
    },
  });
}

export function useDeleteComparison() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: compareApi.remove,
    onSuccess: () => client.invalidateQueries({ queryKey: ['comparisons'] }),
  });
}

export function useSavedSites() {
  return useQuery({ queryKey: ['saved-sites'], queryFn: savedApi.list });
}

export function useAskAdvisor() {
  return useMutation({ mutationFn: advisorApi.ask });
}

/** One analysis and one catchment lookup per site, fetched together for the compare table. */
export function useCompareDetails(ids: string[]) {
  const analyses = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['analysis', id],
      queryFn: () => dashboardApi.analysis(id),
      staleTime: 5 * 60_000,
    })),
  });
  const catchments = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['catchments', id],
      queryFn: () => resultsApi.catchments(id),
      staleTime: 10 * 60_000,
    })),
  });
  const insights = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['insight', id],
      queryFn: () => resultsApi.insight(id),
      staleTime: 10 * 60_000,
    })),
  });
  return { analyses, catchments, insights };
}

export function useUnsaveSite() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: resultsApi.unsave,
    onSuccess: (_data, analysisId) => {
      void client.invalidateQueries({ queryKey: ['saved-sites'] });
      client.setQueryData(['saved-site', analysisId], { saved: false, note: null });
    },
  });
}

export function useReportsForRun(runId: string) {
  return useQuery({ queryKey: ['reports', 'run', runId], queryFn: () => reportsApi.listForRun(runId) });
}

export function useMyReports() {
  return useQuery({ queryKey: ['reports', 'all'], queryFn: reportsApi.list });
}

export function useReport(id: string) {
  return useQuery({ queryKey: ['report', id], queryFn: () => reportsApi.get(id), staleTime: Infinity });
}

export function useCreateReport() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: reportsApi.create,
    onSuccess: () => client.invalidateQueries({ queryKey: ['reports'] }),
  });
}

export function useDeleteReport() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: reportsApi.remove,
    onSuccess: () => client.invalidateQueries({ queryKey: ['reports'] }),
  });
}

export function useShares(reportId: string) {
  return useQuery({ queryKey: ['shares', reportId], queryFn: () => reportsApi.shares(reportId) });
}

export function useCreateShare(reportId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => reportsApi.createShare(reportId),
    onSuccess: () => client.invalidateQueries({ queryKey: ['shares', reportId] }),
  });
}

export function useRevokeShare(reportId: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (shareId: string) => reportsApi.revokeShare(reportId, shareId),
    onSuccess: () => client.invalidateQueries({ queryKey: ['shares', reportId] }),
  });
}

export function useSharedReport(token: string) {
  return useQuery({
    queryKey: ['shared', token],
    queryFn: () => reportsApi.shared(token),
    retry: false,
    staleTime: Infinity,
  });
}
