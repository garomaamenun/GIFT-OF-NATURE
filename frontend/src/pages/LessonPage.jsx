import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BookOpenText,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  // FileText, // PLACEHOLDER: PDF resources disabled until Cloudflare R2 is configured
  ListChecks,
  PlayCircle,
  Target,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { RichNotes, stripMarkdownPreview } from '../components/common/RichNotes';
import { YouTubePlayer } from '../components/lessons/YouTubePlayer';
// PLACEHOLDER: Re-enable MaterialCard once Cloudflare R2 PDF storage is configured
// import { MaterialCard } from '../components/materials/MaterialCard';
import { Badge, EmptyState, ErrorState, LoadingSpinner } from '../components/common/UI';
import { getErrorMessage } from '../services/api';
import { lessonsApi } from '../services/queries';
import { formatDuration } from '../utils/format';

export function LessonPage() {
  const { slug } = useParams();
  const [activeTab, setActiveTab] = useState('overview');
  const [outlineOpenMobile, setOutlineOpenMobile] = useState(false);

  const { data: lesson, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['lesson', 'public', slug],
    queryFn: () => lessonsApi.getPublic(slug),
  });

  if (isLoading) return <LoadingSpinner label="Loading video story..." />;
  if (isError) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16">
        <ErrorState
          title="Story unavailable"
          message={getErrorMessage(error, 'This story may not exist or is not published yet.')}
          onRetry={refetch}
        />
      </div>
    );
  }

  const duration = formatDuration(lesson.duration_seconds);

  const outlineContent = (
    <div className="space-y-4">
      {lesson.outline?.map((ch, idx) => (
        <div key={ch.id}>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 px-2 mb-1.5">
            Sec. {idx + 1}: {ch.title}
          </p>
          <ul className="space-y-1">
            {ch.lessons.map((item) => {
              const isCurrent = item.slug === lesson.slug;
              return (
                <li key={item.id}>
                  <Link
                    to={`/lessons/${item.slug}`}
                    onClick={() => setOutlineOpenMobile(false)}
                    className={`flex items-start gap-2.5 rounded-xl px-3 py-2.5 text-sm transition-colors ${
                      isCurrent
                        ? 'bg-navy-900 text-white font-semibold shadow-sm'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <PlayCircle
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        isCurrent ? 'text-teal-300' : 'text-slate-400'
                      }`}
                    />
                    <span className="flex-1 leading-snug">{item.title}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 mb-6">
        <Link to="/courses" className="hover:text-navy-800">Publications</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to={`/courses/${lesson.course.slug}`} className="hover:text-navy-800 font-medium">
          {lesson.course.title}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-slate-700">{lesson.chapter.title}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Main Player / Notes Area */}
        <div className="lg:col-span-8 space-y-6">
          {lesson.youtube_video_id && (
            <YouTubePlayer videoId={lesson.youtube_video_id} title={lesson.title} />
          )}

          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <Badge tone="teal">{lesson.chapter.title}</Badge>
              {!lesson.youtube_video_id && (
                <Badge tone="navy">
                  <BookOpenText className="w-3 h-3 mr-1" /> Study Notes
                </Badge>
              )}
              {duration && (
                <Badge tone="slate">
                  <Clock className="w-3 h-3 mr-1" /> {duration}
                </Badge>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              {lesson.title}
            </h1>
          </div>

          {/* Mobile Collapsible Outline */}
          <div className="lg:hidden rounded-2xl border border-slate-200 bg-white overflow-hidden">
            <button
              type="button"
              onClick={() => setOutlineOpenMobile((o) => !o)}
              className="w-full px-5 py-3.5 flex items-center justify-between text-sm font-bold text-slate-900 bg-slate-50"
            >
              <span>Publication Outline ({lesson.course.title})</span>
              {outlineOpenMobile ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            {outlineOpenMobile && <div className="p-4 border-t border-slate-200">{outlineContent}</div>}
          </div>

          {/* Tabs: Lesson Notes / Objectives / Resources */}
          <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs">
            <div className="flex border-b border-slate-200 bg-slate-50/70 px-2 pt-2 gap-1 overflow-x-auto">
              {[
                { id: 'overview', label: 'Story Notes' },
                { id: 'objectives', label: `Objectives (${lesson.objectives?.length || 0})` },
                // PLACEHOLDER: Re-enable PDF Resources tab once Cloudflare R2 is configured
                // { id: 'resources', label: `Resources (${lesson.materials?.length || 0})` },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-4 py-2.5 text-sm font-semibold rounded-t-xl border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                    activeTab === tab.id
                      ? 'border-accent-600 text-navy-900 bg-white'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="p-4 sm:p-6">
              {activeTab === 'overview' && (
                lesson.description ? (
                  <RichNotes content={lesson.description} />
                ) : (
                  <p className="text-slate-500 text-sm">
                    No additional written notes provided for this story.
                  </p>
                )
              )}

              {activeTab === 'objectives' && (
                <div className="space-y-5">
                  {stripMarkdownPreview(lesson.chapter?.description) && (
                    <div className="rounded-xl border border-accent-500/25 bg-accent-50/60 p-4 flex items-start gap-3">
                      <span className="w-6 h-6 rounded-lg bg-accent-600 text-white flex items-center justify-center shrink-0 mt-0.5">
                        <Target className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-accent-700">
                          Section Objective · {lesson.chapter.title}
                        </p>
                        <p className="text-sm text-slate-700 mt-0.5 whitespace-pre-line leading-relaxed">
                          {stripMarkdownPreview(lesson.chapter.description)}
                        </p>
                      </div>
                    </div>
                  )}

                  {lesson.objectives?.length > 0 ? (
                    <ul className="space-y-3">
                      {lesson.objectives.map((obj, idx) => (
                        <li key={idx} className="flex items-start gap-3 text-slate-700 text-sm">
                          <CheckCircle2 className="w-5 h-5 text-accent-600 shrink-0 mt-0.5" />
                          <span>{obj}</span>
                        </li>
                      ))}
                    </ul>
                  ) : !stripMarkdownPreview(lesson.chapter?.description) ? (
                    <EmptyState
                      icon={ListChecks}
                      title="No objectives listed"
                      description="Learning objectives have not been specified for this story."
                    />
                  ) : null}
                </div>
              )}

              {/* PLACEHOLDER: PDF Resources tab panel disabled until Cloudflare R2 is configured
              {activeTab === 'resources' && (
                <div>
                  {lesson.materials?.length > 0 ? (
                    <div className="space-y-3">
                      {lesson.materials.map((m) => (
                        <MaterialCard key={m.id} material={m} compact />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      icon={FileText}
                      title="No attached resources"
                      description="There are no downloadable PDF files linked directly to this lesson."
                    />
                  )}
                </div>
              )} */}
            </div>
          </div>

          {/* Previous / Next Navigation */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
            {lesson.previous_lesson ? (
              <Link
                to={`/lessons/${lesson.previous_lesson.slug}`}
                className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 hover:border-navy-300 hover:shadow-sm transition-all"
              >
                <ArrowLeft className="w-5 h-5 text-navy-700 shrink-0" />
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Previous Story
                  </p>
                  <p className="text-sm font-semibold text-slate-900 truncate">
                    {lesson.previous_lesson.title}
                  </p>
                </div>
              </Link>
            ) : (
              <div />
            )}

            {lesson.next_lesson && (
              <Link
                to={`/lessons/${lesson.next_lesson.slug}`}
                className="flex items-center justify-end gap-3 rounded-2xl border border-navy-900 bg-navy-900 text-white p-4 hover:bg-navy-800 shadow-sm transition-all text-right"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-teal-300">
                    Next Story
                  </p>
                  <p className="text-sm font-semibold truncate">{lesson.next_lesson.title}</p>
                </div>
                <ArrowRight className="w-5 h-5 shrink-0" />
              </Link>
            )}
          </div>
        </div>

        {/* Desktop Sidebar Outline */}
        <aside className="hidden lg:block lg:col-span-4 sticky top-24">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs max-h-[calc(100vh-8rem)] overflow-y-auto">
            <div className="pb-4 mb-4 border-b border-slate-100">
              <p className="text-xs font-bold uppercase tracking-wider text-accent-700">
                Publication Outline
              </p>
              <Link
                to={`/courses/${lesson.course.slug}`}
                className="text-base font-bold text-slate-900 hover:text-navy-700 mt-1 block"
              >
                {lesson.course.title}
              </Link>
            </div>
            {outlineContent}
          </div>
        </aside>
      </div>
    </div>
  );
}
