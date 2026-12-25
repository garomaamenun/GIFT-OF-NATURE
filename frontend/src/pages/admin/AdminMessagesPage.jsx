import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Mail, MailOpen, Trash2 } from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingSpinner,
  Pagination,
  useToast,
} from '../../components/common/UI';
import { getErrorMessage } from '../../services/api';
import { contactApi } from '../../services/queries';
import { formatDate } from '../../utils/format';

export function AdminMessagesPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['messages', 'admin', page, unreadOnly],
    queryFn: () => contactApi.listAdmin({ page, limit: 15, unread_only: unreadOnly }),
  });

  const markMutation = useMutation({
    mutationFn: ({ id, isRead }) => contactApi.markRead(id, isRead),
    onMutate: async ({ id, isRead }) => {
      await qc.cancelQueries({ queryKey: ['messages'] });
      await qc.cancelQueries({ queryKey: ['dashboard'] });

      const prevMessages = qc.getQueriesData({ queryKey: ['messages'] });
      const prevDashboardRecent = qc.getQueryData(['dashboard', 'recent-messages']);
      const prevDashboardStats = qc.getQueryData(['dashboard', 'stats']);

      let unreadDelta = 0;
      qc.setQueriesData({ queryKey: ['messages'] }, (old) => {
        if (!old?.data) return old;
        const target = old.data.find((m) => m.id === id);
        if (target && target.is_read !== isRead) {
          unreadDelta = isRead ? -1 : 1;
        }
        const nextData = unreadOnly && isRead
          ? old.data.filter((m) => m.id !== id)
          : old.data.map((m) => (m.id === id ? { ...m, is_read: isRead } : m));
        return { ...old, data: nextData };
      });

      if (prevDashboardRecent) {
        qc.setQueryData(['dashboard', 'recent-messages'], (old) =>
          Array.isArray(old) ? old.map((m) => (m.id === id ? { ...m, is_read: isRead } : m)) : old,
        );
      }

      if (prevDashboardStats && unreadDelta !== 0) {
        qc.setQueryData(['dashboard', 'stats'], (old) =>
          old
            ? { ...old, messages_unread: Math.max(0, (old.messages_unread || 0) + unreadDelta) }
            : old,
        );
      }

      return { prevMessages, prevDashboardRecent, prevDashboardStats };
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prevMessages) {
        ctx.prevMessages.forEach(([key, data]) => qc.setQueryData(key, data));
      }
      if (ctx?.prevDashboardRecent !== undefined) {
        qc.setQueryData(['dashboard', 'recent-messages'], ctx.prevDashboardRecent);
      }
      if (ctx?.prevDashboardStats !== undefined) {
        qc.setQueryData(['dashboard', 'stats'], ctx.prevDashboardStats);
      }
      toast(getErrorMessage(err), 'error');
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['messages'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => contactApi.remove(id),
    onMutate: async (id) => {
      await qc.cancelQueries({ queryKey: ['messages'] });
      await qc.cancelQueries({ queryKey: ['dashboard'] });
      const prevMessages = qc.getQueriesData({ queryKey: ['messages'] });
      const prevDashboardRecent = qc.getQueryData(['dashboard', 'recent-messages']);
      const prevDashboardStats = qc.getQueryData(['dashboard', 'stats']);

      let deletedUnread = false;
      qc.setQueriesData({ queryKey: ['messages'] }, (old) => {
        if (!old?.data) return old;
        const target = old.data.find((m) => m.id === id);
        if (target && !target.is_read) deletedUnread = true;
        return { ...old, data: old.data.filter((m) => m.id !== id) };
      });
      if (prevDashboardRecent) {
        qc.setQueryData(['dashboard', 'recent-messages'], (old) =>
          Array.isArray(old) ? old.filter((m) => m.id !== id) : old,
        );
      }
      if (prevDashboardStats) {
        qc.setQueryData(['dashboard', 'stats'], (old) =>
          old
            ? {
                ...old,
                messages_total: Math.max(0, (old.messages_total || 0) - 1),
                messages_unread: Math.max(0, (old.messages_unread || 0) - (deletedUnread ? 1 : 0)),
              }
            : old,
        );
      }
      setDeleteTarget(null);
      return { prevMessages, prevDashboardRecent, prevDashboardStats };
    },
    onSuccess: () => {
      toast('Message deleted.');
    },
    onError: (err, _id, ctx) => {
      if (ctx?.prevMessages) {
        ctx.prevMessages.forEach(([key, data]) => qc.setQueryData(key, data));
      }
      if (ctx?.prevDashboardRecent !== undefined) {
        qc.setQueryData(['dashboard', 'recent-messages'], ctx.prevDashboardRecent);
      }
      if (ctx?.prevDashboardStats !== undefined) {
        qc.setQueryData(['dashboard', 'stats'], ctx.prevDashboardStats);
      }
      toast(getErrorMessage(err), 'error');
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['messages'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
  });

  const messages = data?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Contact Inbox</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Messages submitted by visitors through the public contact form.
          </p>
        </div>
        <label className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl px-3.5 py-2 cursor-pointer">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => {
              setUnreadOnly(e.target.checked);
              setPage(1);
            }}
          />
          Unread only
        </label>
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : messages.length === 0 ? (
        <EmptyState
          icon={Mail}
          title={unreadOnly ? 'No unread messages' : 'Inbox is empty'}
          description="Visitor inquiries submitted via the Contact page will appear here."
        />
      ) : (
        <div className="space-y-3">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`rounded-2xl border p-5 transition-all ${
                msg.is_read
                  ? 'border-slate-200 bg-white'
                  : 'border-accent-200 bg-accent-50/40 shadow-xs'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {!msg.is_read && (
                      <span className="w-2 h-2 rounded-full bg-accent-600 shrink-0" />
                    )}
                    <h3 className="font-bold text-slate-900">{msg.subject}</h3>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">
                    From <span className="font-semibold">{msg.sender_name}</span> (
                    <a href={`mailto:${msg.sender_email}`} className="text-navy-700 hover:underline">
                      {msg.sender_email}
                    </a>
                    ) · {formatDate(msg.created_at)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => markMutation.mutate({ id: msg.id, isRead: !msg.is_read })}
                  >
                    {msg.is_read ? (
                      <>
                        <MailOpen className="w-3.5 h-3.5" /> Mark Unread
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5" /> Mark Read
                      </>
                    )}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(msg)}
                    className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label="Delete message"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
              <p className="mt-4 pt-3 border-t border-slate-100 text-sm text-slate-700 whitespace-pre-line">
                {msg.message}
              </p>
            </div>
          ))}
          <Pagination meta={data?.meta} onPageChange={setPage} />
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Message?"
        message={`Permanently delete message "${deleteTarget?.subject}" from ${deleteTarget?.sender_name}?`}
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
