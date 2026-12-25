import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BookOpen,
  BookOpenText,
  Edit3,
  Eye,
  EyeOff,
  ImagePlus,
  PlayCircle,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { NotesEditor } from '../../components/admin/NotesEditor';
import { stripMarkdownPreview } from '../../components/common/RichNotes';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  ErrorState,
  LoadingSpinner,
  Modal,
  StatusBadge,
  useToast,
} from '../../components/common/UI';
import { YouTubePlayer } from '../../components/lessons/YouTubePlayer';
import { getErrorMessage } from '../../services/api';
import { chaptersApi, coursesApi, lessonsApi } from '../../services/queries';
import { extractYouTubeIdPreview, resolveMediaUrl } from '../../utils/format';
import { notifyContentUpdated } from '../../utils/sync';

export function AdminCourseDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const toast = useToast();

  const [chModal, setChModal] = useState(false);
  const [editingCh, setEditingCh] = useState(null);
  const [chForm, setChForm] = useState({ title: '', description: '', status: 'published' });

  const [lesModal, setLesModal] = useState(false);
  const [activeChapterId, setActiveChapterId] = useState(null);
  const [editingLes, setEditingLes] = useState(null);
  const [lesForm, setLesForm] = useState({
    title: '',
    description: '',
    youtube_url: '',
    objectivesText: '',
    status: 'published',
  });

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [uploadingCover, setUploadingCover] = useState(false);
  const [removingCover, setRemovingCover] = useState(false);

  const { data: course, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['course', 'admin', id],
    queryFn: () => coursesApi.getAdmin(id),
  });

  const invalidate = () => {
    notifyContentUpdated(qc, [
      ['course'],
      ['courses'],
      ['lessons'],
      ['lesson'],
      ['dashboard'],
    ]);
  };

  const saveChapter = useMutation({
    mutationFn: () => {
      const payload = {
        title: chForm.title,
        description: chForm.description || null,
        status: chForm.status,
      };
      return editingCh ? chaptersApi.update(editingCh.id, payload) : chaptersApi.create(id, payload);
    },
    onSuccess: () => {
      toast(editingCh ? 'Section updated.' : 'Section created.');
      invalidate();
      setChModal(false);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const toggleChapterStatus = useMutation({
    mutationFn: ({ chapterId, status }) => chaptersApi.update(chapterId, { status }),
    onMutate: async ({ chapterId, status }) => {
      await qc.cancelQueries({ queryKey: ['course', 'admin', id] });
      const prev = qc.getQueryData(['course', 'admin', id]);
      qc.setQueryData(['course', 'admin', id], (old) => {
        if (!old?.chapters) return old;
        return {
          ...old,
          chapters: old.chapters.map((ch) => (ch.id === chapterId ? { ...ch, status } : ch)),
        };
      });
      return { prev };
    },
    onSuccess: (_, vars) => {
      toast(
        vars.status === 'published'
          ? 'Section published — now visible on the public website.'
          : 'Section set to draft — hidden from the public website.',
      );
      invalidate();
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev !== undefined) qc.setQueryData(['course', 'admin', id], ctx.prev);
      toast(getErrorMessage(err), 'error');
    },
  });

  const toggleLessonStatus = useMutation({
    mutationFn: ({ lessonId, status }) => lessonsApi.update(lessonId, { status }),
    onMutate: async ({ lessonId, status }) => {
      await qc.cancelQueries({ queryKey: ['course', 'admin', id] });
      const prev = qc.getQueryData(['course', 'admin', id]);
      qc.setQueryData(['course', 'admin', id], (old) => {
        if (!old?.chapters) return old;
        return {
          ...old,
          chapters: old.chapters.map((ch) => ({
            ...ch,
            lessons: (ch.lessons || []).map((les) =>
              les.id === lessonId ? { ...les, status } : les,
            ),
          })),
        };
      });
      return { prev };
    },
    onSuccess: (_, vars) => {
      toast(
        vars.status === 'published'
          ? 'Story published — now visible on the public website.'
          : 'Story set to draft — hidden from the public website.',
      );
      invalidate();
    },
    onError: (err, _vars, ctx) => {
      if (ctx?.prev !== undefined) qc.setQueryData(['course', 'admin', id], ctx.prev);
      toast(getErrorMessage(err), 'error');
    },
  });

  const saveLesson = useMutation({
    mutationFn: () => {
      const payload = {
        title: lesForm.title,
        description: lesForm.description,
        youtube_url: lesForm.youtube_url.trim() || null,
        objectives: lesForm.objectivesText
          .split('\n')
          .map((l) => l.trim())
          .filter(Boolean),
        status: lesForm.status,
      };
      return editingLes
        ? lessonsApi.update(editingLes.id, payload)
        : lessonsApi.create(activeChapterId, payload);
    },
    onSuccess: () => {
      toast(editingLes ? 'Story updated.' : 'Story created.');
      invalidate();
      setLesModal(false);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const reorderMutation = useMutation({
    mutationFn: (chapterIds) => chaptersApi.reorder(id, chapterIds),
    onSuccess: () => {
      toast('Section order updated.');
      invalidate();
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: () => {
      if (deleteTarget.type === 'chapter') return chaptersApi.remove(deleteTarget.item.id);
      return lessonsApi.remove(deleteTarget.item.id);
    },
    onSuccess: () => {
      toast(`${deleteTarget.type === 'chapter' ? 'Section' : 'Story'} deleted.`);
      invalidate();
      setDeleteTarget(null);
    },
    onError: (err) => toast(getErrorMessage(err), 'error'),
  });

  if (isLoading) return <LoadingSpinner />;
  if (isError) return <ErrorState message={getErrorMessage(error)} onRetry={refetch} />;

  const chapters = course.chapters || [];
  const moveChapter = (idx, dir) => {
    const next = [...chapters];
    const swap = idx + dir;
    if (swap < 0 || swap >= next.length) return;
    [next[idx], next[swap]] = [next[swap], next[idx]];
    reorderMutation.mutate(next.map((c) => c.id));
  };

  const previewId = extractYouTubeIdPreview(lesForm.youtube_url);
  const coverUrl = resolveMediaUrl(course.thumbnail_url);

  const handleCoverUpload = async (file) => {
    if (!file) return;
    setUploadingCover(true);
    try {
      await coursesApi.uploadThumbnail(course.id, file);
      toast('Publication cover photo updated.');
      invalidate();
    } catch (err) {
      toast(getErrorMessage(err), 'error');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleCoverRemove = async () => {
    setRemovingCover(true);
    try {
      await coursesApi.removeThumbnail(course.id);
      toast('Publication cover photo removed.');
      invalidate();
    } catch (err) {
      toast(getErrorMessage(err), 'error');
    } finally {
      setRemovingCover(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <Link
          to="/admin/courses"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-navy-800 mb-3"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Publications
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-20 h-14 sm:w-24 sm:h-16 rounded-xl bg-gradient-to-br from-navy-900 to-accent-700 overflow-hidden shrink-0 flex items-center justify-center border border-slate-200">
              {coverUrl ? (
                <img src={coverUrl} alt={course.title} className="w-full h-full object-cover" />
              ) : (
                <BookOpen className="w-6 h-6 text-white/50" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 break-words">
                  {course.title}
                </h1>
                <StatusBadge status={course.status} />
              </div>
              <p className="text-sm text-slate-600 mt-1">
                Organize sections, set section objectives, and publish video or notes-only stories.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5" />
                  {uploadingCover ? 'Uploading...' : coverUrl ? 'Change Cover' : 'Add Cover Photo'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    disabled={uploadingCover || removingCover}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      handleCoverUpload(file);
                    }}
                  />
                </label>
                {coverUrl && (
                  <button
                    type="button"
                    disabled={uploadingCover || removingCover}
                    onClick={handleCoverRemove}
                    className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove Cover
                  </button>
                )}
              </div>
            </div>
          </div>
          <Button
            className="w-full sm:w-auto shrink-0"
            onClick={() => {
              setEditingCh(null);
              setChForm({ title: '', description: '', status: 'published' });
              setChModal(true);
            }}
          >
            <Plus className="w-4 h-4" /> Add Section
          </Button>
        </div>
      </div>

      {chapters.length === 0 ? (
        <EmptyState
          title="No sections yet"
          description="Add your first section to start building this publication's outline."
        />
      ) : (
        <div className="space-y-4">
          {chapters.map((ch, idx) => (
            <div key={ch.id} className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
              <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex flex-col">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveChapter(idx, -1)}
                      className="text-slate-400 hover:text-navy-700 disabled:opacity-30 cursor-pointer"
                      aria-label="Move section up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === chapters.length - 1}
                      onClick={() => moveChapter(idx, 1)}
                      className="text-slate-400 hover:text-navy-700 disabled:opacity-30 cursor-pointer"
                      aria-label="Move section down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-slate-900">
                        Sec. {idx + 1}: {ch.title}
                      </p>
                      <StatusBadge status={ch.status} />
                    </div>
                    {ch.status !== 'published' && (
                      <p className="text-[11px] font-medium text-amber-700 mt-0.5">
                        Hidden on the public website — click Publish to make it visible.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={toggleChapterStatus.isPending}
                    onClick={() =>
                      toggleChapterStatus.mutate({
                        chapterId: ch.id,
                        status: ch.status === 'published' ? 'draft' : 'published',
                      })
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      ch.status === 'published'
                        ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                    }`}
                    title={
                      ch.status === 'published'
                        ? 'Move section to Draft (hide from public)'
                        : 'Publish section (show on public website)'
                    }
                  >
                    {ch.status === 'published' ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" /> Unpublish
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" /> Publish
                      </>
                    )}
                  </button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setActiveChapterId(ch.id);
                      setEditingLes(null);
                      setLesForm({
                        title: '',
                        description: '',
                        youtube_url: '',
                        objectivesText: '',
                        status: 'published',
                      });
                      setLesModal(true);
                    }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Story
                  </Button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCh(ch);
                      setChForm({
                        title: ch.title,
                        description: stripMarkdownPreview(ch.description || ''),
                        status: ch.status,
                      });
                      setChModal(true);
                    }}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                    aria-label={`Edit ${ch.title}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget({ type: 'chapter', item: ch })}
                    className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {stripMarkdownPreview(ch.description) && (
                <div className="mx-5 mt-4 rounded-xl border border-accent-500/25 bg-accent-50/50 px-4 py-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Target className="w-4 h-4 text-accent-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-accent-700">
                        Section Objective
                      </span>
                      <p className="text-sm text-slate-700 mt-0.5 whitespace-pre-line">
                        {stripMarkdownPreview(ch.description)}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingCh(ch);
                      setChForm({
                        title: ch.title,
                        description: stripMarkdownPreview(ch.description || ''),
                        status: ch.status,
                      });
                      setChModal(true);
                    }}
                    className="shrink-0 text-[11px] font-semibold text-navy-700 hover:text-accent-700 cursor-pointer"
                  >
                    Edit
                  </button>
                </div>
              )}

              {ch.lessons?.length > 0 ? (
                <ul className="divide-y divide-slate-100">
                  {ch.lessons.map((les) => (
                    <li key={les.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        {les.youtube_video_id ? (
                          <PlayCircle className="w-4 h-4 text-accent-600 shrink-0" />
                        ) : (
                          <BookOpenText className="w-4 h-4 text-navy-700 shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 truncate">{les.title}</p>
                          <p className="text-xs text-slate-500">
                            {les.youtube_video_id
                              ? `YouTube ID: ${les.youtube_video_id}`
                              : 'Notes-only story'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <StatusBadge status={les.status} />
                        <button
                          type="button"
                          disabled={toggleLessonStatus.isPending}
                          onClick={() =>
                            toggleLessonStatus.mutate({
                              lessonId: les.id,
                              status: les.status === 'published' ? 'draft' : 'published',
                            })
                          }
                          className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                            les.status === 'published'
                              ? 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                          }`}
                          title={
                            les.status === 'published'
                              ? 'Unpublish story'
                              : 'Publish story'
                          }
                        >
                          {les.status === 'published' ? 'Hide' : 'Publish'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setActiveChapterId(ch.id);
                            setEditingLes(les);
                            setLesForm({
                              title: les.title,
                              description: les.description || '',
                              youtube_url: les.youtube_video_id
                                ? `https://www.youtube.com/watch?v=${les.youtube_video_id}`
                                : '',
                              objectivesText: (les.objectives || []).join('\n'),
                              status: les.status,
                            });
                            setLesModal(true);
                          }}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 cursor-pointer"
                          aria-label={`Edit ${les.title}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ type: 'lesson', item: les })}
                          className="rounded-lg border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 py-4 text-xs text-slate-500">No stories in this section yet.</p>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Chapter Modal */}
      <Modal
        open={chModal}
        onClose={() => setChModal(false)}
        title={editingCh ? 'Edit Section' : 'Add Section'}
        maxWidth="max-w-xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveChapter.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Title *</label>
            <input
              required
              value={chForm.title}
              onChange={(e) => setChForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">
              Section Objective
            </label>
            <textarea
              rows={3}
              maxLength={2000}
              value={chForm.description}
              onChange={(e) => setChForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Briefly describe what students will learn or achieve in this section..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <p className="text-xs text-slate-500 mt-1">
              Shown as a concise objective banner for this section. Detailed study notes belong on stories.
            </p>
          </div>
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Status</label>
            <select
              value={chForm.status}
              onChange={(e) => setChForm({ ...chForm, status: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="published">Published (visible to everyone)</option>
              <option value="draft">Draft (hidden on public site)</option>
              <option value="archived">Archived (hidden on public site)</option>
            </select>
            <p className="text-xs text-slate-500 mt-1">
              Only <strong>Published</strong> sections appear on the public publication page.
            </p>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="secondary" onClick={() => setChModal(false)}>Cancel</Button>
            <Button type="submit" loading={saveChapter.isPending}>Save Section</Button>
          </div>
        </form>
      </Modal>

      {/* Lesson Modal */}
      <Modal
        open={lesModal}
        onClose={() => setLesModal(false)}
        title={editingLes ? 'Edit Story' : 'Add Story'}
        maxWidth="max-w-3xl"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveLesson.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Title *</label>
            <input
              required
              value={lesForm.title}
              onChange={(e) => setLesForm((f) => ({ ...f, title: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">
              YouTube URL or Video ID <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <input
              placeholder="https://www.youtube.com/watch?v=... or leave blank for notes-only story"
              value={lesForm.youtube_url}
              onChange={(e) => setLesForm({ ...lesForm, youtube_url: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
            <p className="text-xs text-slate-500 mt-1">
              Optional — leave blank to create a study-notes story without a video, or paste a YouTube watch, youtu.be, or embed URL.
            </p>
          </div>

          {previewId && (
            <div className="max-w-sm">
              <p className="text-xs font-semibold text-emerald-700 mb-1">
                Embed Preview (ID: {previewId})
              </p>
              <YouTubePlayer videoId={previewId} title={lesForm.title || 'Preview'} />
            </div>
          )}

          <NotesEditor
            label="Story Notes"
            helperText="Shown formatted on the story page (with or without a video) and previewed on hover cards."
            value={lesForm.description}
            onChange={(val) => setLesForm((f) => ({ ...f, description: val }))}
            templateKind="lesson"
            rows={7}
            maxLength={10000}
            placeholder="Add a clear story summary, key takeaways, tips, or code snippets..."
          />

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">
              Learning Objectives (one per line)
            </label>
            <textarea
              rows={3}
              value={lesForm.objectivesText}
              onChange={(e) => setLesForm({ ...lesForm, objectivesText: e.target.value })}
              placeholder="Understand the core concept&#10;Apply it to a practical example"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-1">Status</label>
            <select
              value={lesForm.status}
              onChange={(e) => setLesForm({ ...lesForm, status: e.target.value })}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="published">Published (visible to everyone)</option>
              <option value="draft">Draft (hidden on public site)</option>
              <option value="archived">Archived (hidden on public site)</option>
            </select>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="secondary" onClick={() => setLesModal(false)}>Cancel</Button>
            <Button type="submit" loading={saveLesson.isPending}>Save Story</Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.type === 'chapter' ? 'Section' : 'Story'}?`}
        message={`Are you sure you want to permanently delete "${deleteTarget?.item?.title}"?`}
        loading={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
