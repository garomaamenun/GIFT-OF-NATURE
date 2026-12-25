import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Clock,
  // FileText, // PLACEHOLDER: PDF materials disabled until Cloudflare R2 is configured
  Layers,
  PlayCircle,
  Target,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
// PLACEHOLDER: Re-enable MaterialCard once Cloudflare R2 PDF storage is configured
// import { MaterialCard } from '../components/materials/MaterialCard';
import { HoverTemplateCard } from '../components/common/HoverTemplateCard';
import { stripMarkdownPreview } from '../components/common/RichNotes';
import { Badge, EmptyState, ErrorState, LoadingSpinner } from '../components/common/UI';
import { LessonHoverPreview } from '../components/lessons/LessonHoverPreview';
import { getErrorMessage } from '../services/api';
import { coursesApi } from '../services/queries';
import { formatDuration, resolveMediaUrl } from '../utils/format';

function ChapterLessonCard({ lesson, index }) {
  const [hovered, setHovered] = useState(false);
  const duration = formatDuration(lesson.duration_seconds);
  const previewText = stripMarkdownPreview(lesson.description);

  return (
    <HoverTemplateCard
      to={`/lessons/${lesson.slug}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      maxTilt={4}
      className="rounded-xl border border-slate-200 bg-white hover:border-accent-500/70 flex flex-col"
    >
      <LessonHoverPreview
        videoId={lesson.youtube_video_id}
        thumbnailUrl={lesson.thumbnail_url}
        title={lesson.title}
        durationSeconds={lesson.duration_seconds}
        hovered={hovered}
        notesPreview={previewText}
      />
      <div className="relative z-20 p-3.5 flex-1 flex flex-col justify-between gap-2">
        <div>
          <div className="flex items-center justify-between gap-2 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-accent-700">
              Story {index + 1}
            </span>
            {duration && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Clock className="w-3 h-3" /> {duration}
              </span>
            )}
          </div>
          <h4 className="font-bold text-slate-900 text-sm leading-snug line-clamp-2 group-hover:text-navy-800">
            {lesson.title}
          </h4>
        </div>
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent-700 opacity-85 group-hover:opacity-100 transition-opacity">
          {lesson.youtube_video_id ? 'Watch story' : 'Read notes'}
          <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
        </span>
      </div>
    </HoverTemplateCard>
  );
}

function ChapterObjectiveBanner({ objective }) {
  const cleanObjective = stripMarkdownPreview(objective);
  if (!cleanObjective) return null;

  return (
    <div className="mx-5 sm:mx-6 mt-5 rounded-xl border border-accent-500/25 bg-accent-50/60 px-4 py-3 flex items-start gap-3">
      <span className="w-6 h-6 rounded-lg bg-accent-600 text-white flex items-center justify-center shrink-0 mt-0.5">
        <Target className="w-3.5 h-3.5" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wider text-accent-700">
          Section Objective
        </p>
        <p className="text-sm text-slate-700 mt-0.5 whitespace-pre-line leading-relaxed">
          {cleanObjective}
        </p>
      </div>
    </div>
  );
}

export function CourseDetailPage() {
  const { slug } = useParams();
  const { data: course, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['course', 'public', slug],
    queryFn: () => coursesApi.getPublic(slug),
  });

  if (isLoading) return <LoadingSpinner label="Loading publication..." />;
  if (isError) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <ErrorState
          title="Publication not found"
          message={getErrorMessage(error, 'This publication may not exist or is not published yet.')}
          onRetry={refetch}
        />
      </div>
    );
  }

  const firstLesson = course.chapters?.flatMap((c) => c.lessons || [])[0];
  const coverUrl = resolveMediaUrl(course.thumbnail_url);

  return (
    <div>
      {/* Course Banner */}
      <section className="bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12 lg:py-16">
          <Link
            to="/courses"
            className="inline-flex items-center gap-1.5 text-sm text-slate-300 hover:text-white mb-6"
          >
            <ArrowLeft className="w-4 h-4" /> Back to publications
          </Link>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-7">
              {course.category && (
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  <span className="rounded-md bg-teal-500/20 border border-teal-400/30 text-teal-200 px-2.5 py-1 text-xs font-semibold">
                    {course.category.name}
                  </span>
                </div>
              )}
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight">
                {course.title}
              </h1>
              <p className="mt-4 text-slate-300 text-base sm:text-lg leading-relaxed whitespace-pre-line">
                {course.description}
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-6 text-sm text-slate-200">
                <span className="inline-flex items-center gap-2">
                  <Layers className="w-4 h-4 text-teal-300" />
                  {course.chapter_count} {course.chapter_count === 1 ? 'Section' : 'Sections'}
                </span>
                <span className="inline-flex items-center gap-2">
                  <PlayCircle className="w-4 h-4 text-teal-300" />
                  {course.lesson_count} {course.lesson_count === 1 ? 'Story' : 'Stories'}
                </span>
                {/* PLACEHOLDER: PDF Materials count disabled until Cloudflare R2 is configured
                <span className="inline-flex items-center gap-2">
                  <FileText className="w-4 h-4 text-teal-300" />
                  {course.material_count} {course.material_count === 1 ? 'Material' : 'Materials'}
                </span> */}
              </div>

              {firstLesson && (
                <div className="mt-8">
                  <Link
                    to={`/lessons/${firstLesson.slug}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-accent-600 hover:bg-accent-500 text-white font-semibold px-6 py-3 shadow-lg transition-colors"
                  >
                    <PlayCircle className="w-5 h-5" /> Start First Story
                  </Link>
                </div>
              )}
            </div>

            <div className="lg:col-span-5">
              <div className="aspect-video rounded-2xl overflow-hidden bg-gradient-to-br from-navy-800 to-accent-700/70 border border-white/15 shadow-2xl">
                {coverUrl ? (
                  <img
                    src={coverUrl}
                    alt={course.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center mb-3">
                      <BookOpen className="w-8 h-8 text-teal-200" />
                    </div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-white/70">
                      {course.category?.name || 'Publication Overview'}
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Curriculum & Materials */}
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-12 space-y-12">
        <section>
          <h2 className="text-2xl font-bold text-slate-900 mb-6">Publication Outline</h2>
          {course.chapters?.length === 0 ? (
            <EmptyState
              icon={Layers}
              title="Outline coming soon"
              description="No published sections have been added to this publication yet."
            />
          ) : (
            <div className="space-y-6">
              {course.chapters.map((chapter, idx) => (
                <div
                  key={chapter.id}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs"
                >
                  <div className="px-5 sm:px-6 py-4 bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 text-white flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-teal-300">
                        Section {idx + 1}
                      </p>
                      <h3 className="text-lg sm:text-xl font-bold mt-0.5">{chapter.title}</h3>
                    </div>
                    <span className="shrink-0 rounded-full bg-white/10 border border-white/15 px-3 py-1 text-xs font-semibold text-teal-100">
                      {chapter.lessons?.length || 0}{' '}
                      {(chapter.lessons?.length || 0) === 1 ? 'story' : 'stories'}
                    </span>
                  </div>

                  {chapter.description && <ChapterObjectiveBanner objective={chapter.description} />}

                  <div className="p-5 sm:p-6">
                    {chapter.lessons?.length > 0 ? (
                      <>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3">
                          Stories — hover any card to preview highlights
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {chapter.lessons.map((lesson, lIdx) => (
                            <ChapterLessonCard key={lesson.id} lesson={lesson} index={lIdx} />
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="text-sm text-slate-500">
                        No published stories in this section yet.
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* PLACEHOLDER: Course PDF Study Materials disabled until Cloudflare R2 is configured
        {course.materials?.length > 0 && (
          <section>
            <h2 className="text-2xl font-bold text-slate-900 mb-6">Course Study Materials</h2>
            <div className="space-y-3">
              {course.materials.map((m) => (
                <MaterialCard key={m.id} material={m} />
              ))}
            </div>
          </section>
        )} */}
      </div>
    </div>
  );
}
