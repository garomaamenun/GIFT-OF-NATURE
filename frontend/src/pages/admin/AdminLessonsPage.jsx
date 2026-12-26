import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, ExternalLink, Eye, EyeOff, PlayCircle, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingSpinner,
  Modal,
  Pagination,
  StatusBadge,
  useToast,
} from '../../components/common/UI';
import { NotesEditor } from '../../components/admin/NotesEditor';
import { YouTubePlayer } from '../../components/lessons/YouTubePlayer';
import { getErrorMessage } from '../../services/api';
import { lessonsApi } from '../../services/queries';
import { extractYouTubeIdPreview } from '../../utils/format';
import { notifyContentUpdated } from '../../utils/sync';

export function AdminLessonsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [form, setForm] = useState({
    title: '',
    description: '',
    youtube_url: '',
    objectivesText: '',
    status: 'published',
  });

  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['lessons', 'admin', page, search],
    queryFn: () => lessonsApi.listAdmin({ page, limit: 15, search: search || undefined }),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      lessonsApi.update(editing.id, {
        title: form.title,
        description: form.description,
        youtube_url: form.youtube_url.trim() || null,
        objectives: form.objectivesText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        status: form.status,
      }),
    onSuccess: () => {
      toast('Story updated.');
      notifyContentUpdated(qc, [['lessons'], ['lesson'], ['courses'], ['course'], ['dashboard']]);
      setEditing(null);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }) => lessonsApi.update(id, { status }),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: ['lessons', 'admin'] });
      const prevLessons = qc.getQueriesData({ queryKey: ['lessons', 'admin'] });
      qc.setQueriesData({ queryKey: ['lessons', 'admin'] }, (old) => {
        if (!old?.data) return old;
        return {
          ...old,
          data: old.data.map((l) => (l.id === id ? { ...l, status } : l)),
        };
      });
      return { prevLessons };
    },
    onSuccess: (_, vars) => {
      toast(
        vars.status === 'published'
          ? 'Story published — now visible on the public website.'
          : 'Story hidden from the public website.',
      );
      notifyContentUpdated(qc, [['lessons'], ['lesson'], ['courses'], ['course'], ['dashboard']]);
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prevLessons) {
        ctx.prevLessons.forEach(([key, data]) => qc.setQueryData(key, data));
      }
      toast(getErrorMessage(err), 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => lessonsApi.remove(id),
    onSuccess: () => {
      toast('Story deleted.');
      notifyContentUpdated(qc, [['lessons'], ['lesson'], ['courses'], ['course'], ['dashboard']]);
      setDeleteTarget(null);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const openEdit = (l) => {
    setEditing(l);
    setForm({
      title: l.title,
      description: l.description || '',
      youtube_url: l.youtube_video_id
        ? `https://www.youtube.com/watch?v=${l.youtube_video_id}`
        : '',
      objectivesText: (l.objectives || []).join('\n'),
      status: l.status,
    });
  };

  const lessons = data?.data || [];
  const previewId = extractYouTubeIdPreview(form.youtube_url);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-zinc-900">Video Stories</h1>
          <p className="text-sm text-zinc-600 mt-0.5">
            Review and edit stories across all publications. To add a new story, open a publication&apos;s
            outline view.
          </p>
        </div>
        <Link to="/admin/courses">
          <Button variant="secondary">Go to Publications</Button>
        </Link>
      </div>

      <input
        type="search"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setPage(1);
        }}
        placeholder="Filter stories by title..."
        className="w-full max-w-md rounded-xl border border-zinc-300 bg-white px-4 py-2 text-sm focus:border-indigo-600 outline-none"
      />

      {isLoading ? (
        <LoadingSpinner />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : lessons.length === 0 ? (
        <EmptyState
          icon={PlayCircle}
          title="No video stories found"
          description="Open a publication outline to create your first YouTube video story."
        />
      ) : (
        <div className="space-y-4">
          {/* Mobile card list */}
          <div className="md:hidden space-y-3">
            {lessons.map((l) => (
              <div key={l.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 line-clamp-2">{l.title}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {l.youtube_video_id ? `ID: ${l.youtube_video_id}` : 'Notes-only story'}
                    </p>
                    <p className="text-xs text-slate-600 mt-1">
                      <span className="font-semibold text-slate-800">{l.course_title || '—'}</span>
                      {l.chapter_title ? ` · ${l.chapter_title}` : ''}
                    </p>
                  </div>
                  <StatusBadge status={l.status} />
                </div>
                <div className="flex items-center justify-end gap-1.5 pt-2.5 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={toggleStatusMutation.isPending}
                    onClick={() =>
                      toggleStatusMutation.mutate({
                        id: l.id,
                        status: l.status === 'published' ? 'draft' : 'published',
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      l.status === 'published'
                        ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                  >
                    {l.status === 'published' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    {l.status === 'published' ? 'Unpublish' : 'Publish'}
                  </button>
                  {l.status === 'published' && (
                    <a
                      href={`/lessons/${l.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-lg border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-100"
                      title="Open public story"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => openEdit(l)}
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(l)}
                    className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block rounded-2xl border border-slate-200 bg-white overflow-x-auto shadow-xs">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Story</th>
                <th className="px-4 py-3.5">Publication / Section</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {lessons.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <p className="font-bold text-slate-900">{l.title}</p>
                    <p className="text-xs text-slate-500">
                      {l.youtube_video_id ? `ID: ${l.youtube_video_id}` : 'Notes-only story'}
                    </p>
                  </td>
                  <td className="px-4 py-4 text-xs text-slate-600">
                    <p className="font-semibold text-slate-800">{l.course_title || '—'}</p>
                    <p>{l.chapter_title || '—'}</p>
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge status={l.status} />
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={toggleStatusMutation.isPending}
                        onClick={() =>
                          toggleStatusMutation.mutate({
                            id: l.id,
                            status: l.status === 'published' ? 'draft' : 'published',
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          l.status === 'published'
                            ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                        title={l.status === 'published' ? 'Unpublish story' : 'Publish story'}
                      >
                        {l.status === 'published' ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {l.status === 'published' && (
                        <a
                          href={`/lessons/${l.slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-zinc-200 p-1.5 text-zinc-600 hover:bg-zinc-100"
                          title="Open public story"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        type="button"
                        onClick={() => openEdit(l)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(l)}
                        className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <Pagination meta={data?.meta} onPageChange={setPage} />
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit Story"
        maxWidth="max-w-3xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Title</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">
              YouTube URL <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <input
              placeholder="https://www.youtube.com/watch?v=... or leave blank for notes-only"
              value={form.youtube_url}
              onChange={(e) => setForm({ ...form, youtube_url: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          {previewId && (
            <div className="max-w-sm">
              <YouTubePlayer videoId={previewId} title={form.title} />
            </div>
          )}
          <NotesEditor
            label="Story Notes"
            helperText="Shown formatted below the video player and previewed on hover cards."
            value={form.description}
            onChange={(val) => setForm((f) => ({ ...f, description: val }))}
            templateKind="lesson"
            rows={7}
            maxLength={10000}
          />
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">
              Objectives (one per line)
            </label>
            <textarea
              rows={3}
              value={form.objectivesText}
              onChange={(e) => setForm({ ...form, objectivesText: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Status</label>
            <select
              value={form.status}
              onChange={(e) => setForm({ ...form, status: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" loading={updateMutation.isPending}>Save Changes</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Story?"
        message={`Permanently delete "${deleteTarget?.title}"?`}
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
