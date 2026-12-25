import { ArrowRight, BookOpen, Layers, PlayCircle } from 'lucide-react';
import { resolveMediaUrl } from '../../utils/format';
import { HoverTemplateCard } from '../common/HoverTemplateCard';
import { Badge } from '../common/UI';

export function CourseCard({ course }) {
  const coverUrl = resolveMediaUrl(course.thumbnail_url);

  return (
    <HoverTemplateCard
      to={`/courses/${course.slug}`}
      className="flex flex-col rounded-2xl border border-slate-200 bg-white shadow-xs hover:border-accent-500/60"
    >
      <div className="relative aspect-video bg-gradient-to-br from-navy-900 via-navy-800 to-accent-700 overflow-hidden">
        {coverUrl ? (
          <img
            src={coverUrl}
            alt={course.title}
            loading="lazy"
            className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-500 ease-out"
          />
        ) : (
          <div className="relative w-full h-full flex flex-col items-center justify-center p-4 text-center">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(20,184,166,0.28),transparent_55%)]" />
            <div className="relative w-12 h-12 rounded-2xl bg-white/10 border border-white/15 flex items-center justify-center mb-2 group-hover:scale-110 transition-transform duration-500">
              <BookOpen className="w-6 h-6 text-teal-200" />
            </div>
            <span className="relative text-[11px] font-semibold uppercase tracking-wider text-white/70 line-clamp-1 max-w-[85%]">
              {course.category?.name || 'Publication'}
            </span>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-navy-950/80 via-navy-950/35 to-transparent opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300 flex items-end justify-between px-4 pb-3">
          <span className="text-xs font-semibold text-white">Open Publication</span>
          <ArrowRight className="w-4 h-4 text-teal-300 transition-transform duration-300 group-hover:translate-x-1" />
        </div>
        {course.is_featured && (
          <span className="absolute top-3 left-3 rounded-full bg-accent-600 text-white text-[11px] font-semibold px-2.5 py-0.5 shadow-sm">
            Featured
          </span>
        )}
      </div>

      <div className="relative z-20 flex flex-col flex-1 p-5">
        <div className="flex items-center gap-2 flex-wrap mb-2.5">
          {course.category && <Badge tone="teal">{course.category.name}</Badge>}
        </div>

        <h3 className="text-lg font-bold text-slate-900 group-hover:text-navy-700 transition-colors line-clamp-2">
          {course.title}
        </h3>
        <p className="mt-2 text-sm text-slate-600 line-clamp-2 flex-1">
          {course.description || 'Explore structured sections, video stories, and study notes.'}
        </p>

        <div className="mt-4 pt-3.5 border-t border-slate-100 flex items-center justify-between text-xs font-medium text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-navy-600" />
            {course.chapter_count} {course.chapter_count === 1 ? 'Section' : 'Sections'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <PlayCircle className="w-3.5 h-3.5 text-accent-600" />
            {course.lesson_count} {course.lesson_count === 1 ? 'Story' : 'Stories'}
          </span>
        </div>
      </div>
    </HoverTemplateCard>
  );
}
