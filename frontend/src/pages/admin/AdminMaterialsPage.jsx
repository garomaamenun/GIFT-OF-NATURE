import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, FileText, Trash2, UploadCloud } from 'lucide-react';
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
import { categoriesApi, coursesApi, lessonsApi, materialsApi } from '../../services/queries';
import { formatBytes, formatDate } from '../../utils/format';

export function AdminMaterialsPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [page, setPage] = useState(1);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploadForm, setUploadForm] = useState({
    title: '',
    description: '',
    status: 'draft',
    category_id: '',
    course_id: '',
    lesson_id: '',
  });
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const { data: categories = [] } = useQuery({
    queryKey: ['categories', 'admin'],
    queryFn: categoriesApi.listAdmin,
  });
  const { data: coursesRes } = useQuery({
    queryKey: ['courses', 'admin', 'select'],
    queryFn: () => coursesApi.listAdmin({ page: 1, limit: 100 }),
  });
  const { data: lessonsRes } = useQuery({
    queryKey: ['lessons', 'admin', 'select'],
    queryFn: () => lessonsApi.listAdmin({ page: 1, limit: 100 }),
  });
  const { data, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['materials', 'admin', page],
    queryFn: () => materialsApi.listAdmin({ page, limit: 15 }),
  });

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!selectedFile) {
      toast('Please select a PDF file to upload.', 'error');
      return;
    }
    const fd = new FormData();
    fd.append('file', selectedFile);
    fd.append('title', uploadForm.title);
    if (uploadForm.description) fd.append('description', uploadForm.description);
    fd.append('status', uploadForm.status);
    if (uploadForm.category_id) fd.append('category_id', uploadForm.category_id);
    if (uploadForm.course_id) fd.append('course_id', uploadForm.course_id);
    if (uploadForm.lesson_id) fd.append('lesson_id', uploadForm.lesson_id);

    setUploading(true);
    setUploadProgress(0);
    try {
      await materialsApi.upload(fd, setUploadProgress);
      toast('PDF uploaded to R2 successfully.');
      qc.invalidateQueries({ queryKey: ['materials'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setUploadOpen(false);
      setSelectedFile(null);
      setUploadForm({ title: '', description: '', status: 'draft', category_id: '', course_id: '', lesson_id: '' });
    } catch (err) {
      toast(getErrorMessage(err), 'error');
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  const updateMutation = useMutation({
    mutationFn: () =>
      materialsApi.update(editing.id, {
        title: editing.title,
        description: editing.description || null,
        status: editing.status,
        category_id: editing.category_id || null,
        course_id: editing.course_id || null,
        lesson_id: editing.lesson_id || null,
      }),
    onSuccess: () => {
      toast('Material updated.');
      qc.invalidateQueries({ queryKey: ['materials'] });
      setEditing(null);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id) => materialsApi.remove(id),
    onSuccess: () => {
      toast('Material deleted and R2 cleanup requested.');
      qc.invalidateQueries({ queryKey: ['materials'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setDeleteTarget(null);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const materials = data?.data || [];
  const courses = coursesRes?.data || [];
  const lessons = lessonsRes?.data || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Study Materials (PDFs)</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Upload PDF files to Cloudflare R2 and link them to publications or stories.
          </p>
        </div>
        <Button onClick={() => setUploadOpen(true)}>
          <UploadCloud className="w-4 h-4" /> Upload PDF
        </Button>
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : materials.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No PDF materials uploaded yet"
          description="Upload lecture notes, slides, or handouts to share with learners."
          action={<Button onClick={() => setUploadOpen(true)}>Upload First PDF</Button>}
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white overflow-x-auto shadow-xs">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-50 border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Document</th>
                <th className="px-4 py-3.5">Linked To</th>
                <th className="px-4 py-3.5">Size</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-5 py-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {materials.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-4">
                    <p className="font-bold text-slate-900">{m.title}</p>
                    <p className="text-xs text-slate-500">
                      {m.original_filename} · {formatDate(m.created_at)}
                    </p>
                  </td>
                  <td className="px-4 py-4 text-xs text-slate-600">
                    {m.category?.name && <p>Category: {m.category.name}</p>}
                    {m.course_title && <p>Publication: {m.course_title}</p>}
                    {m.lesson_title && <p>Story: {m.lesson_title}</p>}
                    {!m.category && !m.course_title && !m.lesson_title && 'Standalone'}
                  </td>
                  <td className="px-4 py-4 text-xs text-slate-600">{formatBytes(m.file_size)}</td>
                  <td className="px-4 py-4"><StatusBadge status={m.status} /></td>
                  <td className="px-5 py-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditing({ ...m })}
                        className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(m)}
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
          <div className="px-5 pb-4">
            <Pagination meta={data?.meta} onPageChange={setPage} />
          </div>
        </div>
      )}

      {/* Upload Modal */}
      <Modal open={uploadOpen} onClose={() => !uploading && setUploadOpen(false)} title="Upload Study Material (PDF)">
        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">PDF File *</label>
            <input
              type="file"
              accept="application/pdf,.pdf"
              required
              onChange={(e) => {
                const file = e.target.files?.[0] || null;
                setSelectedFile(file);
                if (file && !uploadForm.title) {
                  setUploadForm((f) => ({
                    ...f,
                    title: file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '),
                  }));
                }
              }}
              className="w-full text-sm file:mr-4 file:rounded-lg file:border-0 file:bg-indigo-50 file:px-4 file:py-2 file:text-xs file:font-semibold file:text-indigo-700 hover:file:bg-indigo-100"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Title *</label>
            <input
              required
              value={uploadForm.title}
              onChange={(e) => setUploadForm({ ...uploadForm, title: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Description</label>
            <textarea
              rows={2}
              value={uploadForm.description}
              onChange={(e) => setUploadForm({ ...uploadForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Category</label>
              <select
                value={uploadForm.category_id}
                onChange={(e) => setUploadForm({ ...uploadForm, category_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">None</option>
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Status</label>
              <select
                value={uploadForm.status}
                onChange={(e) => setUploadForm({ ...uploadForm, status: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Publication (optional)</label>
              <select
                value={uploadForm.course_id}
                onChange={(e) => setUploadForm({ ...uploadForm, course_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">None</option>
                {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Story (optional)</label>
              <select
                value={uploadForm.lesson_id}
                onChange={(e) => setUploadForm({ ...uploadForm, lesson_id: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">None</option>
                {lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
              </select>
            </div>
          </div>

          {uploading && (
            <div className="space-y-1">
              <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-indigo-600 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 text-right">{uploadProgress}%</p>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="secondary" disabled={uploading} onClick={() => setUploadOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={uploading}>Upload PDF</Button>
          </div>
        </form>
      </Modal>

      {/* Edit Metadata Modal */}
      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title="Edit Material Metadata">
        {editing && (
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
                value={editing.title}
                onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold text-slate-800 mb-1">Description</label>
              <textarea
                rows={3}
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">Category</label>
                <select
                  value={editing.category_id || ''}
                  onChange={(e) => setEditing({ ...editing, category_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">None</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">Status</label>
                <select
                  value={editing.status}
                  onChange={(e) => setEditing({ ...editing, status: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">Publication</label>
                <select
                  value={editing.course_id || ''}
                  onChange={(e) => setEditing({ ...editing, course_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">None</option>
                  {courses.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1">Story</label>
                <select
                  value={editing.lesson_id || ''}
                  onChange={(e) => setEditing({ ...editing, lesson_id: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="">None</option>
                  {lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
              <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
              <Button type="submit" loading={updateMutation.isPending}>Save Changes</Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Study Material?"
        message={`This removes "${deleteTarget?.title}" from the database and deletes the stored PDF from Cloudflare R2.`}
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate(deleteTarget.id)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
