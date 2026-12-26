import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Edit3, FolderKanban, Plus, Trash2 } from 'lucide-react';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingSpinner,
  Modal,
  useToast,
} from '../../components/common/UI';
import { getErrorMessage } from '../../services/api';
import { categoriesApi } from '../../services/queries';
import { notifyContentUpdated } from '../../utils/sync';

export function AdminCategoriesPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', description: '' });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteMode, setDeleteMode] = useState('unassign');
  const [reassignToId, setReassignToId] = useState('');

  const { data: categories = [], isLoading, isError, error, refetch } = useQuery({
    queryKey: ['categories', 'admin'],
    queryFn: categoriesApi.listAdmin,
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name,
        description: form.description || null,
      };
      return editing
        ? categoriesApi.update(editing.id, payload)
        : categoriesApi.create(payload);
    },
    onSuccess: () => {
      toast(editing ? 'Category updated.' : 'Category created.');
      notifyContentUpdated(qc, [['categories'], ['courses'], ['course'], ['dashboard']]);
      setModalOpen(false);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: ({ id, options }) => categoriesApi.remove(id, options),
    onSuccess: () => {
      toast('Category deleted.');
      notifyContentUpdated(qc, [['categories'], ['courses'], ['course'], ['dashboard']]);
      setDeleteTarget(null);
    },
    onError: async (err) => {
      if (err?.response?.data?.error?.code === 'CATEGORY_IN_USE') {
        const res = await refetch();
        const latest = (res.data || []).find((c) => c.id === deleteTarget?.id);
        if (latest) {
          setDeleteTarget(latest);
        }
      }
      toast(getErrorMessage(err), 'error');
    },
  });

  const otherCategories = deleteTarget
    ? categories.filter((c) => c.id !== deleteTarget.id)
    : [];
  const deleteTargetInUse =
    Boolean(deleteTarget) &&
    ((deleteTarget.course_count || 0) > 0 || (deleteTarget.material_count || 0) > 0);

  const openDeleteDialog = (cat) => {
    const others = categories.filter((c) => c.id !== cat.id);
    setDeleteTarget(cat);
    setDeleteMode('unassign');
    setReassignToId(others[0]?.id || '');
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (!deleteTargetInUse) {
      deleteMutation.mutate({ id: deleteTarget.id });
      return;
    }
    const options =
      deleteMode === 'reassign' && reassignToId
        ? { reassignToId }
        : { unassign: true };
    deleteMutation.mutate({ id: deleteTarget.id, options });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">Categories</h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Organize publications and study materials by subject. Referenced categories are protected
            from accidental deletion.
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setForm({ name: '', description: '' });
            setModalOpen(true);
          }}
        >
          <Plus className="w-4 h-4" /> New Category
        </Button>
      </div>

      {isLoading ? (
        <LoadingSpinner />
      ) : isError ? (
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      ) : categories.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No categories yet"
          description="Create subject categories such as Computer Science, Mathematics, or Web Development."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => (
            <div key={cat.id} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-bold text-slate-900">{cat.name}</h3>
                </div>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(cat);
                      setForm({
                        name: cat.name,
                        description: cat.description || '',
                      });
                      setModalOpen(true);
                    }}
                    className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openDeleteDialog(cat)}
                    className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              {cat.description && (
                <p className="text-xs text-slate-600 mt-3 line-clamp-2 flex-1">{cat.description}</p>
              )}
              <div className="mt-4 pt-3 border-t border-slate-100 text-xs text-slate-500">
                {cat.course_count} publications · {cat.material_count} materials
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Category' : 'Create Category'}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Name *</label>
            <input
              required
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Description</label>
            <textarea
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button>
            <Button type="submit" loading={saveMutation.isPending}>Save Category</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget) && !deleteTargetInUse}
        title="Delete Category?"
        message={`Delete "${deleteTarget?.name}"?`}
        loading={deleteMutation.isPending}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
      />

      <Modal
        open={Boolean(deleteTarget) && deleteTargetInUse}
        onClose={() => {
          if (!deleteMutation.isPending) setDeleteTarget(null);
        }}
        title="Delete Category?"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600">
            <span className="font-semibold text-slate-900">"{deleteTarget?.name}"</span> is
            currently referenced by{' '}
            <span className="font-semibold text-slate-900">
              {deleteTarget?.course_count || 0} publication(s)
            </span>{' '}
            and{' '}
            <span className="font-semibold text-slate-900">
              {deleteTarget?.material_count || 0} material(s)
            </span>
            . Choose what should happen to those items before deleting:
          </p>

          <div className="space-y-2.5">
            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
              <input
                type="radio"
                name="category-delete-mode"
                value="unassign"
                checked={deleteMode === 'unassign'}
                onChange={() => setDeleteMode('unassign')}
                className="mt-0.5"
              />
              <span className="text-sm">
                <span className="block font-semibold text-slate-900">Leave uncategorized</span>
                <span className="block text-xs text-slate-500">
                  Remove this category from those items and delete it.
                </span>
              </span>
            </label>

            {otherCategories.length > 0 && (
              <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 p-3 cursor-pointer hover:bg-slate-50">
                <input
                  type="radio"
                  name="category-delete-mode"
                  value="reassign"
                  checked={deleteMode === 'reassign'}
                  onChange={() => setDeleteMode('reassign')}
                  className="mt-0.5"
                />
                <span className="flex-1 text-sm space-y-2">
                  <span className="block font-semibold text-slate-900">
                    Move to another category
                  </span>
                  <select
                    value={reassignToId}
                    disabled={deleteMode !== 'reassign'}
                    onChange={(e) => setReassignToId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm disabled:bg-slate-100 disabled:text-slate-400"
                  >
                    {otherCategories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button
              variant="secondary"
              disabled={deleteMutation.isPending}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              loading={deleteMutation.isPending}
              disabled={deleteMode === 'reassign' && !reassignToId}
              onClick={confirmDelete}
            >
              Delete Category
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
