import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, Edit3, Eye, EyeOff, FolderOpen, ImagePlus, Plus, Trash2 } from 'lucide-react';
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
import { getErrorMessage } from '../../services/api';
import { categoriesApi, coursesApi } from '../../services/queries';
import { resolveMediaUrl } from '../../utils/format';
import { notifyContentUpdated } from '../../utils/sync';

const EMPTY_FORM = {
  title: '',
  description: '',
  category_id: '',
  status: 'published',
  is_featured: false,
};

export function AdminCoursesPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [uploadingId, setUploadingId] = useState(null);
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState(null);
  const [removeCoverOnSave, setRemoveCoverOnSave] = useState(false);

  useEffect(() => {
    if (!coverFile) {
      setCoverPreview(null);
      return;
    }
    const url = URL.createObjectURL(coverFile);
    setCoverPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [coverFile]);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories', 'admin'],
    queryFn: categoriesApi.listAdmin,
  });
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['courses', 'admin', page],
    queryFn: () => coursesApi.listAdmin({ page, limit: 12 }),
  });

  const saveMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...form,
        category_id: form.category_id || null,
      };
      const saved = editing
        ? await coursesApi.update(editing.id, payload)
        : await coursesApi.create(payload);

      if (coverFile) {
        await coursesApi.uploadThumbnail(saved.id, coverFile);
      } else if (editing && removeCoverOnSave && editing.thumbnail_url) {
        await coursesApi.removeThumbnail(saved.id);
      }
      return saved;
    },
    onSuccess: () => {
      toast(editing ? 'Publication updated.' : 'Publication created.');
      notifyContentUpdated(qc, [['courses'], ['course'], ['lessons'], ['lesson'], ['dashboard']]);
      setModalOpen(false);
      setEditing(null);
      setCoverFile(null);
      setRemoveCoverOnSave(false);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const toggleStatusMutation = useMutation({
    mutationFn: ({ id, status }) => coursesApi.update(id, { status }),
    onMutate: async ({ id, status }) => {
      await qc.cancelQueries({ queryKey: ['courses', 'admin'] });
      const prevCourses = qc.getQueriesData({ queryKey: ['courses', 'admin'] });
      qc.setQueriesData({ queryKey: ['courses', 'admin'] }, (old) => {
        if (!old?.data) return old;
        return {
          ...old,
          data: old.data.map((c) => (c.id === id ? { ...c, status } : c)),
        };
      });
      return { prevCourses };
    },
    onSuccess: (_, vars) => {
      toast(
        vars.status === 'published'
          ? 'Publication published — now visible on the public website.'
          : 'Publication hidden from the public website.',
      );
      notifyContentUpdated(qc, [['courses'], ['course'], ['lessons'], ['lesson'], ['dashboard']]);
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prevCourses) {
        ctx.prevCourses.forEach(([key, data]) => qc.setQueryData(key, data));
      }
      toast(getErrorMessage(err), 'error');
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => coursesApi.remove(id),
    onSuccess: () => {
      toast('Publication deleted.');
      notifyContentUpdated(qc, [['courses'], ['course'], ['lessons'], ['lesson'], ['dashboard']]);
      setDeleteTarget(null);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setCoverFile(null);
    setRemoveCoverOnSave(false);
    setModalOpen(true);
  };

  const openEdit = (c) => {
    setEditing(c);
    setForm({
      title: c.title,
      description: c.description || '',
      category_id: c.category_id || '',
      status: c.status,
      is_featured: c.is_featured,
    });
    setCoverFile(null);
    setRemoveCoverOnSave(false);
    setModalOpen(true);
  };

  const handleThumbUpload = async (courseId, file) => {
    if (!file) return;
    setUploadingId(courseId);
    try {
      await coursesApi.uploadThumbnail(courseId, file);
      toast('Publication cover photo updated.');
      notifyContentUpdated(qc, [['courses'], ['course'], ['lessons'], ['lesson'], ['dashboard']]);
    } catch (err) {
      toast(getErrorMessage(err), 'error');
    } finally {
      setUploadingId(null);
    }
  };

  const courses = data?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Publications & Sections</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Create publications, upload thumbnails, and open a publication to manage sections and stories.
          </p>
        </div>
        <Button variant="primary" onClick={openCreate}>
          <Plus className="w-4 h-4" /> New Publication
        </Button>
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : courses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No publications yet"
          description="Create your first publication to start adding sections and video stories."
          action={<Button onClick={openCreate}>Create First Publication</Button>}
        />
      ) : (
        <div className="space-y-4">
          {/* Mobile card list */}
          <div className="md:hidden space-y-3">
            {courses.map((c) => {
              const thumbUrl = resolveMediaUrl(c.thumbnail_url);
              return (
                <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs space-y-3">
                  <div className="flex items-start gap-3">
                    <div className="w-20 h-14 rounded-xl bg-navy-900 overflow-hidden shrink-0 flex items-center justify-center">
                      {thumbUrl ? (
                        <img src={thumbUrl} alt={c.title} className="w-full h-full object-cover" />
                      ) : (
                        <BookOpen className="w-5 h-5 text-white/50" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-bold text-slate-900 line-clamp-2">{c.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {c.category?.name || 'Uncategorized'} · {c.chapter_count} sec · {c.lesson_count} stories
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        <StatusBadge status={c.status} />
                        {c.is_featured && (
                          <span className="text-[11px] font-semibold text-accent-700 bg-accent-50 px-2 py-0.5 rounded-full">
                            Featured
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                    <Link
                      to={`/admin/courses/${c.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-navy-50 text-navy-800 px-3 py-1.5 text-xs font-semibold hover:bg-navy-100"
                    >
                      <FolderOpen className="w-3.5 h-3.5" /> Outline
                    </Link>
                    <div className="flex items-center gap-1.5">
                      <label className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 cursor-pointer" title="Upload cover photo">
                        <ImagePlus className={`w-4 h-4 ${uploadingId === c.id ? 'animate-pulse text-accent-600' : ''}`} />
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            handleThumbUpload(c.id, file);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        disabled={toggleStatusMutation.isPending}
                        onClick={() =>
                          toggleStatusMutation.mutate({
                            id: c.id,
                            status: c.status === 'published' ? 'draft' : 'published',
                          })
                        }
                        className={`inline-flex items-center justify-center rounded-lg border p-2 transition-colors cursor-pointer ${
                          c.status === 'published'
                            ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                        title={c.status === 'published' ? 'Unpublish publication' : 'Publish publication'}
                      >
                        {c.status === 'published' ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        aria-label={`Edit ${c.title}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        className="rounded-lg border border-red-200 p-2 text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label={`Delete ${c.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop table */}
          <div className="hidden md:block rounded-2xl border border-slate-200 bg-white overflow-x-auto shadow-xs">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Publication</th>
                <th className="px-4 py-3.5">Category</th>
                <th className="px-4 py-3.5">Content</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {courses.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-16 h-10 rounded-lg bg-navy-900 overflow-hidden shrink-0 flex items-center justify-center">
                        {c.thumbnail_url ? (
                          <img src={resolveMediaUrl(c.thumbnail_url)} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <BookOpen className="w-4 h-4 text-white/50" />
                        )}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900">{c.title}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-4 text-slate-600">{c.category?.name || '—'}</td>
                  <td className="px-4 py-4 text-xs text-slate-600">
                    {c.chapter_count} sec · {c.lesson_count} stories
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex items-center gap-1.5">
                      <StatusBadge status={c.status} />
                      {c.is_featured && (
                        <span className="text-[11px] font-semibold text-accent-700 bg-accent-50 px-2 py-0.5 rounded-full">
                          Featured
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        disabled={toggleStatusMutation.isPending}
                        onClick={() =>
                          toggleStatusMutation.mutate({
                            id: c.id,
                            status: c.status === 'published' ? 'draft' : 'published',
                          })
                        }
                        className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          c.status === 'published'
                            ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                            : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                        }`}
                        title={c.status === 'published' ? 'Unpublish publication' : 'Publish publication'}
                      >
                        {c.status === 'published' ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <Link
                        to={`/admin/courses/${c.id}`}
                        className="inline-flex items-center gap-1 rounded-lg bg-navy-50 text-navy-800 px-2.5 py-1.5 text-xs font-semibold hover:bg-navy-100"
                      >
                        <FolderOpen className="w-3.5 h-3.5" /> Outline
                      </Link>
                      <label className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer" title="Upload cover photo">
                        <ImagePlus className={`w-4 h-4 ${uploadingId === c.id ? 'animate-pulse text-accent-600' : ''}`} />
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            handleThumbUpload(c.id, file);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                        aria-label={`Edit ${c.title}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(c)}
                        className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                        aria-label={`Delete ${c.title}`}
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
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setCoverFile(null);
          setRemoveCoverOnSave(false);
        }}
        title={editing ? 'Edit Publication' : 'Create Publication'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          {/* Cover Photo Picker */}
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1.5">
              Cover Photo <span className="font-normal text-slate-500">(recommended 16:9)</span>
            </label>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3.5">
              <div className="w-full sm:w-40 aspect-video rounded-xl border border-slate-200 bg-gradient-to-br from-navy-900 to-accent-700 overflow-hidden shrink-0 flex items-center justify-center">
                {coverPreview || (!removeCoverOnSave && editing?.thumbnail_url) ? (
                  <img
                    src={coverPreview || resolveMediaUrl(editing.thumbnail_url)}
                    alt="Publication cover preview"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <BookOpen className="w-7 h-7 text-white/40" />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <ImagePlus className="w-4 h-4" />
                  {coverPreview || (!removeCoverOnSave && editing?.thumbnail_url)
                    ? 'Change Photo'
                    : 'Upload Cover Photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) {
                        setCoverFile(file);
                        setRemoveCoverOnSave(false);
                      }
                    }}
                  />
                </label>
                {(coverPreview || (!removeCoverOnSave && editing?.thumbnail_url)) && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setCoverFile(null);
                      setRemoveCoverOnSave(true);
                    }}
                    className="!text-red-600 !border-red-200 hover:!bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </Button>
                )}
                <p className="w-full text-[11px] text-slate-500">
                  JPEG, PNG, or WebP up to 5 MB.
                </p>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-accent-600"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Description</label>
            <textarea
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-accent-600"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Category</label>
              <select
                value={form.category_id}
                onChange={(e) => setForm({ ...form, category_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>{cat.name}</option>
                ))}
              </select>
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
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.is_featured}
              onChange={(e) => setForm({ ...form, is_featured: e.target.checked })}
              className="rounded border-slate-300 text-accent-600"
            />
            Feature this publication on the homepage
          </label>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saveMutation.isPending}>
              {editing ? 'Save Changes' : 'Create Publication'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Publication?"
        message={`This will permanently delete "${deleteTarget?.title}" and all of its sections and stories.`}
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
