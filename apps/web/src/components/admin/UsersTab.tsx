'use client';

import { USER_ROLES, type AdminUserRow, type UserRole } from '@where2open/contracts';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { adminApi } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import type { Translate } from '../../lib/format';
import ConfirmDialog from '../ConfirmDialog';
import { Badge, EmptyState, ErrorBox, Spinner } from '../ui';

const PAGE = 25;

function UserDetail({ user, canManage, isSuper, isSelf, onClose }: { user: AdminUserRow; canManage: boolean; isSuper: boolean; isSelf: boolean; onClose: () => void }) {
  const t = useTranslations() as Translate;
  const client = useQueryClient();
  const [reason, setReason] = useState('');
  const [role, setRole] = useState<UserRole>(user.role);
  const [failed, setFailed] = useState(false);
  const detail = useQuery({ queryKey: ['admin', 'user', user.id], queryFn: () => adminApi.user(user.id) });

  const refresh = () => {
    setFailed(false);
    void client.invalidateQueries({ queryKey: ['admin'] });
  };
  const toggle = useMutation({
    mutationFn: () => adminApi.setActive(user.id, { active: !user.isActive, reason: reason.trim() || undefined }),
    onSuccess: refresh,
    onError: () => setFailed(true),
  });
  const restore = useMutation({
    mutationFn: () => adminApi.restoreUser(user.id),
    onSuccess: refresh,
    onError: () => setFailed(true),
  });
  const changeRole = useMutation({
    mutationFn: () => adminApi.setRole(user.id, role),
    onSuccess: refresh,
    onError: () => setFailed(true),
  });

  const d = detail.data;
  return (
    <div className="mt-3 space-y-3 rounded-lg bg-canvas p-3">
      {detail.isPending && <Spinner label={t('Admin.loading')} />}
      {detail.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => detail.refetch()} />}
      {d && (
        <>
          <p>{t('Admin.users.joined', { date: new Date(d.createdAt).toLocaleDateString() })}</p>
          <p>
            {d.quota === null
              ? t('Admin.users.usedUnlimited', { used: d.usedThisMonth })
              : t('Admin.users.usedLine', { used: d.usedThisMonth, quota: d.quota })}
            {d.planExpiresAt && ` · ${t('Admin.users.planUntil', { date: new Date(d.planExpiresAt).toLocaleDateString() })}`}
          </p>
          <p>{t('Admin.users.sessions', { count: d.activeSessions })}</p>
          <div>
            <p className="font-semibold">{t('Admin.users.recentRuns')}</p>
            {d.recentRuns.length === 0 ? (
              <p className="text-muted">{t('Admin.users.noRuns')}</p>
            ) : (
              <ul className="list-disc pl-5">
                {d.recentRuns.map((r) => (
                  <li key={r.id}>
                    {r.name} · {t(`Dashboard.status.${r.status}`)} · {new Date(r.createdAt).toLocaleDateString()}
                  </li>
                ))}
              </ul>
            )}
          </div>
          {d.recentEvents.length > 0 && (
            <div>
              <p className="font-semibold">{t('Admin.users.recentEvents')}</p>
              <ul className="list-disc pl-5">
                {d.recentEvents.map((e, i) => (
                  <li key={i}>
                    {e.type} · {new Date(e.createdAt).toLocaleDateString()}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
      <div className="flex flex-wrap items-end gap-3 border-t border-line pt-3">
        {isSelf ? (
          <p className="text-muted">{t('Admin.users.cannotSelf')}</p>
        ) : !canManage ? (
          <p className="text-muted">{t('Admin.users.cannotAdmin')}</p>
        ) : user.deleted ? (
          <div className="grid gap-2">
            <p className="text-muted">{t('Admin.users.deletedNote')}</p>
            <div>
              <ConfirmDialog
                trigger={t('Admin.users.restore')}
                title={t('Admin.users.restoreTitle')}
                body={t('Admin.users.restoreBody')}
                confirmLabel={t('Admin.users.restore')}
                cancelLabel={t('Admin.users.cancel')}
                busy={restore.isPending}
                onConfirm={() => restore.mutate()}
                triggerClassName="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft"
              />
            </div>
          </div>
        ) : (
          <>
            {user.isActive && (
              <label className="grid gap-1">
                <span className="text-xs font-medium text-ink-soft">{t('Admin.users.reason')}</span>
                <input
                  value={reason}
                  maxLength={300}
                  onChange={(e) => setReason(e.target.value)}
                  className="rounded-lg border border-line px-3 py-2"
                />
              </label>
            )}
            <ConfirmDialog
              trigger={user.isActive ? t('Admin.users.suspend') : t('Admin.users.reactivate')}
              title={user.isActive ? t('Admin.users.suspendTitle') : t('Admin.users.reactivateTitle')}
              body={user.isActive ? t('Admin.users.suspendBody') : t('Admin.users.reactivateBody')}
              confirmLabel={user.isActive ? t('Admin.users.suspend') : t('Admin.users.reactivate')}
              cancelLabel={t('Admin.users.cancel')}
              busy={toggle.isPending}
              onConfirm={() => toggle.mutate()}
            />
          </>
        )}
        {isSuper && !isSelf && (
          <div className="flex items-end gap-2">
            <label className="grid gap-1">
              <span className="text-xs font-medium text-ink-soft">{t('Admin.users.changeRole')}</span>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as UserRole)}
                className="rounded-lg border border-line bg-surface px-3 py-2"
              >
                {USER_ROLES.map((r) => (
                  <option key={r} value={r}>
                    {t(`Admin.users.roles.${r}`)}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={role === user.role || changeRole.isPending}
              onClick={() => changeRole.mutate()}
              className="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft disabled:opacity-60"
            >
              {t('Admin.users.roleSave')}
            </button>
          </div>
        )}
        <button type="button" onClick={onClose} className="ml-auto rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft">
          {t('Admin.users.close')}
        </button>
      </div>
      {failed && <ErrorBox message={t('Admin.failed')} />}
    </div>
  );
}

export default function UsersTab() {
  const t = useTranslations() as Translate;
  const { state } = useAuth();
  const me = state.status === 'signedIn' ? state.user : null;
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const [status, setStatus] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);

  const query = useInfiniteQuery({
    queryKey: ['admin', 'users', q, role, status],
    queryFn: ({ pageParam }) => adminApi.users({ q: q.trim(), role, status, limit: PAGE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, all) => {
      const loaded = all.reduce((n, p) => n + p.items.length, 0);
      return loaded < last.total ? loaded : undefined;
    },
    placeholderData: keepPreviousData,
  });
  const rows = query.data?.pages.flatMap((p) => p.items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;

  return (
    <div className="space-y-3">
      <div className="grid gap-2 md:grid-cols-[2fr_1fr_1fr]">
        <label className="grid gap-1">
          <span className="text-xs font-medium text-ink-soft">{t('Admin.users.search')}</span>
          <input value={q} onChange={(e) => setQ(e.target.value)} className="rounded-lg border border-line px-3 py-2" />
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-medium text-ink-soft">{t('Admin.users.role')}</span>
          <select value={role} onChange={(e) => setRole(e.target.value)} className="rounded-lg border border-line bg-surface px-3 py-2">
            <option value="">{t('Admin.users.anyRole')}</option>
            {USER_ROLES.map((r) => (
              <option key={r} value={r}>
                {t(`Admin.users.roles.${r}`)}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-xs font-medium text-ink-soft">{t('Admin.users.status')}</span>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-line bg-surface px-3 py-2">
            <option value="">{t('Admin.users.anyStatus')}</option>
            <option value="active">{t('Admin.users.active')}</option>
            <option value="suspended">{t('Admin.users.suspended')}</option>
            <option value="deleted">{t('Admin.users.deleted')}</option>
          </select>
        </label>
      </div>
      {query.isPending && <Spinner label={t('Admin.loading')} />}
      {query.isError && <ErrorBox message={t('Admin.failed')} onRetry={() => query.refetch()} />}
      {query.data && <p className="text-muted">{t('Admin.users.total', { count: total })}</p>}
      {query.data && rows.length === 0 && <EmptyState title={t('Admin.none')} />}
      <ul className="grid gap-2">
        {rows.map((u) => {
          const isSelf = u.id === me?.id;
          const canManage = me?.role === 'super_admin' || u.role === 'user';
          return (
            <li key={u.id} className="rounded-xl border border-line bg-surface p-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {u.fullName} <span className="font-normal text-muted">· {u.email}</span>
                  </p>
                  <p className="text-xs text-muted">
                    {t('Admin.users.runs')}: {u.runCount} · {t('Admin.users.lastSeen')}:{' '}
                    {u.lastSeenAt ? new Date(u.lastSeenAt).toLocaleDateString() : t('Admin.users.never')}
                  </p>
                </div>
                <Badge tone="brand">{t(`Subscription.planNames.${u.planCode}`)}</Badge>
                {u.role !== 'user' && <Badge tone="amber">{t(`Admin.users.roles.${u.role}`)}</Badge>}
                {u.deleted ? (
                  <Badge tone="danger">{t('Admin.users.deleted')}</Badge>
                ) : (
                  !u.isActive && <Badge tone="danger">{t('Admin.users.suspended')}</Badge>
                )}
                {!u.emailVerified && <Badge>{t('Admin.users.unverified')}</Badge>}
                <button
                  type="button"
                  aria-expanded={openId === u.id}
                  onClick={() => setOpenId(openId === u.id ? null : u.id)}
                  className="rounded-lg border border-line px-3 py-1 font-semibold hover:bg-brand-soft"
                >
                  {t('Admin.users.open')}
                </button>
              </div>
              {openId === u.id && (
                <UserDetail
                  user={u}
                  canManage={canManage}
                  isSuper={me?.role === 'super_admin'}
                  isSelf={isSelf}
                  onClose={() => setOpenId(null)}
                />
              )}
            </li>
          );
        })}
      </ul>
      {query.hasNextPage && (
        <button
          type="button"
          disabled={query.isFetchingNextPage}
          onClick={() => query.fetchNextPage()}
          className="rounded-lg border border-line px-4 py-2 font-semibold hover:bg-brand-soft disabled:opacity-60"
        >
          {t('Admin.users.more')}
        </button>
      )}
    </div>
  );
}
