import { useQuery } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowRight,
  BookOpen,
  FileText,
  FolderKanban,
  Layers,
  Mail,
  PlayCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { ErrorState, LoadingSpinner, StatusBadge } from '../../components/common/UI';
import { getErrorMessage } from '../../services/api';
import { dashboardApi } from '../../services/queries';
import { formatDate } from '../../utils/format';

export function AdminDashboardPage() {
  const { data: stats, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['dashboard', 'stats'],
    queryFn: dashboardApi.stats,
  });
  const { data: recentContent = [] } = useQuery({
    queryKey: ['dashboard', 'recent-content'],
    queryFn: () => dashboardApi.recentContent(20),
  });
  // PLACEHOLDER: Recent contact messages paused while email/contact form is hidden
  // const { data: recentMessages = [] } = useQuery({
  //   queryKey: ['dashboard', 'recent-messages'],
  //   queryFn: () => dashboardApi.recentMessages(15),
  // });

  if (isLoading) return <LoadingSpinner label="Loading dashboard..." />;
  if (isError) return <ErrorState message={getErrorMessage(error)} onRetry={refetch} />;

  const cards = [
    {
      label: 'Publications',
      value: stats.courses_total,
      sub: `${stats.courses_published} published`,
      icon: BookOpen,
      to: '/admin/courses',
      color: 'bg-navy-50 text-navy-700',
    },
    {
      label: 'Sections',
      value: stats.chapters_total,
      sub: 'Across all publications',
      icon: Layers,
      to: '/admin/courses',
      color: 'bg-indigo-50 text-indigo-700',
    },
    {
      label: 'Video Stories',
      value: stats.lessons_total,
      sub: `${stats.lessons_published} published`,
      icon: PlayCircle,
      to: '/admin/lessons',
      color: 'bg-accent-50 text-accent-700',
    },
    // PLACEHOLDER: Study Materials (PDF) stat card disabled until Cloudflare R2 is configured
    // {
    //   label: 'Study Materials',
    //   value: stats.materials_total,
    //   sub: `${stats.materials_published} published`,
    //   icon: FileText,
    //   to: '/admin/materials',
    //   color: 'bg-amber-50 text-amber-700',
    // },
    {
      label: 'Categories',
      value: stats.categories_total,
      sub: 'Content taxonomy',
      icon: FolderKanban,
      to: '/admin/categories',
      color: 'bg-slate-100 text-slate-700',
    },
    // PLACEHOLDER: Messages stat card hidden while email/contact form is disabled
    // {
    //   label: 'Messages',
    //   value: stats.messages_total,
    //   sub: `${stats.messages_unread} unread`,
    //   icon: Mail,
    //   to: '/admin/messages',
    //   color: 'bg-rose-50 text-rose-700',
    // },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">Dashboard Overview</h1>
          <p className="text-sm text-slate-600 mt-1">
            Monitor published content and drafts across your portfolio.
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            to="/admin/courses"
            className="rounded-lg bg-navy-900 text-white px-4 py-2 text-sm font-semibold hover:bg-navy-800"
          >
            Manage Publications
          </Link>
          {/* PLACEHOLDER: Re-enable Upload PDF shortcut once Cloudflare R2 is configured
          <Link
            to="/admin/materials"
            className="rounded-lg bg-white border border-slate-300 text-slate-800 px-4 py-2 text-sm font-semibold hover:bg-slate-50"
          >
            Upload PDF
          </Link> */}
        </div>
      </div>

      {stats.pending_cleanup_tasks > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
          <span>
            There are <strong>{stats.pending_cleanup_tasks}</strong> pending R2 storage cleanup
            task(s) queued for retry.
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              to={card.to}
              className="rounded-2xl border border-slate-200 bg-white p-5 hover:border-navy-200 hover:shadow-sm transition-all flex items-center justify-between gap-4"
            >
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {card.label}
                </p>
                <p className="text-3xl font-extrabold text-slate-900 mt-1">{card.value}</p>
                <p className="text-xs text-slate-500 mt-1">{card.sub}</p>
              </div>
              <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${card.color}`}>
                <Icon className="w-6 h-6" />
              </div>
            </Link>
          );
        })}
      </div>

      <div className="grid grid-cols-1 gap-6">
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
            <h2 className="font-bold text-slate-900">Recently Updated Content</h2>
          </div>
          {recentContent.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No content created yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto overscroll-contain">
              {recentContent.map((item) => (
                <li key={`${item.type}-${item.id}`} className="px-6 py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm text-slate-900 truncate">{item.title}</p>
                    <p className="text-xs text-slate-500">
                      {{ course: 'Publication', chapter: 'Section', lesson: 'Story', material: 'Material' }[item.type] || item.type} · {formatDate(item.updated_at)}
                    </p>
                  </div>
                  <StatusBadge status={item.status} />
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* PLACEHOLDER: Recent Contact Messages panel hidden while email/contact form is disabled
        <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col">
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between shrink-0">
            <h2 className="font-bold text-slate-900">Recent Contact Messages</h2>
            <Link
              to="/admin/messages"
              className="text-xs font-semibold text-navy-700 hover:underline inline-flex items-center gap-1"
            >
              View inbox <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
          {recentMessages.length === 0 ? (
            <p className="p-6 text-sm text-slate-500">No messages received yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto overscroll-contain">
              {recentMessages.map((msg) => (
                <li key={msg.id} className="px-6 py-3.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`text-sm truncate ${msg.is_read ? 'font-medium text-slate-700' : 'font-bold text-slate-900'}`}>
                      {msg.subject}
                    </p>
                    <p className="text-xs text-slate-500 truncate">
                      {msg.sender_name} ({msg.sender_email})
                    </p>
                  </div>
                  {!msg.is_read && (
                    <span className="shrink-0 rounded-full bg-accent-100 text-accent-700 px-2 py-0.5 text-[11px] font-bold">
                      New
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section> */}
      </div>
    </div>
  );
}
