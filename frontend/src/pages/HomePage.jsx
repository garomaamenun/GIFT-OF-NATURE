import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowRight,
  BookOpen,
  // FileText, // PLACEHOLDER: PDF materials disabled until Cloudflare R2 is configured
  GraduationCap,
  Mail,
  PlayCircle,
  Sparkles,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { CourseCard } from '../components/courses/CourseCard';
import { HoverTemplateCard } from '../components/common/HoverTemplateCard';
import { stripMarkdownPreview } from '../components/common/RichNotes';
import { LessonHoverPreview } from '../components/lessons/LessonHoverPreview';
// PLACEHOLDER: Re-enable MaterialCard once Cloudflare R2 PDF storage is configured
// import { MaterialCard } from '../components/materials/MaterialCard';
import { Badge, Button, EmptyState, SkeletonCard } from '../components/common/UI';
import { coursesApi, lessonsApi, /* materialsApi, */ portfolioApi } from '../services/queries';
import { resolveMediaUrl } from '../utils/format';

function RecentLessonCard({ lesson }) {
  const [hovered, setHovered] = useState(false);
  const notesPreview = stripMarkdownPreview(lesson.description);

  return (
    <HoverTemplateCard
      to={`/lessons/${lesson.slug}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      className="rounded-2xl border border-slate-200 bg-white hover:border-accent-500/60 flex flex-col"
    >
      <LessonHoverPreview
        videoId={lesson.youtube_video_id}
        thumbnailUrl={lesson.thumbnail_url}
        title={lesson.title}
        durationSeconds={lesson.duration_seconds}
        hovered={hovered}
        notesPreview={notesPreview}
      />
      <div className="relative z-20 p-4 flex-1 flex flex-col">
        {lesson.course_title && (
          <p className="text-[11px] font-semibold uppercase tracking-wider text-accent-700 mb-1 truncate">
            {lesson.course_title}
          </p>
        )}
        <h3 className="font-bold text-slate-900 text-sm group-hover:text-navy-700 line-clamp-2">
          {lesson.title}
        </h3>
        <span className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent-700 opacity-80 group-hover:opacity-100 transition-opacity">
          {lesson.youtube_video_id ? 'Watch & read notes' : 'Read notes'}
          <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 group-hover:translate-x-1" />
        </span>
      </div>
    </HoverTemplateCard>
  );
}

export function HomePage() {
  const { data: portfolio } = useQuery({
    queryKey: ['portfolio', 'public'],
    queryFn: portfolioApi.getPublic,
  });

  const { data: featuredRes, isLoading: coursesLoading } = useQuery({
    queryKey: ['courses', 'home'],
    queryFn: () => coursesApi.listPublic({ page: 1, limit: 3 }),
  });

  const { data: lessonsRes, isLoading: lessonsLoading } = useQuery({
    queryKey: ['lessons', 'home'],
    queryFn: () => lessonsApi.listPublic({ page: 1, limit: 4 }),
  });

  // PLACEHOLDER: PDF Study Materials query paused until Cloudflare R2 is configured
  // const { data: materialsRes, isLoading: materialsLoading } = useQuery({
  //   queryKey: ['materials', 'home'],
  //   queryFn: () => materialsApi.listPublic({ page: 1, limit: 4 }),
  // });

  const courses = featuredRes?.data || [];
  const lessons = lessonsRes?.data || [];
  // const materials = materialsRes?.data || [];

  return (
    <div>
      {/* 1. Hero section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(20,184,166,0.22),transparent_55%)]" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12 sm:py-20 lg:py-28">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-7">
              <span className="inline-flex items-center gap-2 rounded-full border border-teal-400/30 bg-teal-500/10 px-3.5 py-1 text-xs font-semibold text-teal-200 mb-5 sm:mb-6">
                <Sparkles className="w-3.5 h-3.5" /> Open Educational Portfolio
              </span>
              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]">
                {portfolio?.full_name
                  ? `Learn with ${portfolio.full_name}`
                  : 'Structured Learning, Made Accessible'}
              </h1>
              <p className="mt-5 text-lg sm:text-xl text-slate-300 max-w-2xl leading-relaxed">
                {portfolio?.headline ||
                  'Explore curated video publications and section-by-section stories — freely accessible with no account required.'}
              </p>
              <div className="mt-8 flex flex-wrap gap-3.5">
                <Link to="/courses">
                  <Button variant="accent" size="lg">
                    Explore Publications <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                {/* PLACEHOLDER: Re-enable Study Materials (PDF) CTA once Cloudflare R2 is configured */}
                {/* <Link to="/materials">
                  <Button
                    variant="secondary"
                    size="lg"
                    className="!bg-white/10 !text-white !border-white/25 hover:!bg-white/20"
                  >
                    Study Materials
                  </Button>
                </Link> */}
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="rounded-3xl border border-white/15 bg-white/5 backdrop-blur-sm p-6 sm:p-8 shadow-2xl">
                <div className="flex items-center gap-4 mb-6">
                  {portfolio?.profile_image_url ? (
                    <img
                      src={resolveMediaUrl(portfolio.profile_image_url)}
                      alt={portfolio.full_name || 'Educator'}
                      className="w-16 h-16 rounded-2xl object-cover ring-2 ring-teal-400/40"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-accent-600/90 flex items-center justify-center">
                      <GraduationCap className="w-8 h-8 text-white" />
                    </div>
                  )}
                  <div>
                    <p className="text-xs uppercase tracking-wider text-teal-300 font-semibold">
                      Instructor & Author
                    </p>
                    <p className="text-lg font-bold text-white">
                      {portfolio?.full_name || 'Personal Learning Hub'}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="rounded-2xl bg-white/10 p-4">
                    <p className="text-2xl font-extrabold text-white">
                      {featuredRes?.meta?.total ?? courses.length}
                    </p>
                    <p className="text-xs text-slate-300 mt-1">Publications</p>
                  </div>
                  <div className="rounded-2xl bg-white/10 p-4">
                    <p className="text-2xl font-extrabold text-white">
                      {lessonsRes?.meta?.total ?? lessons.length}
                    </p>
                    <p className="text-xs text-slate-300 mt-1">Stories</p>
                  </div>
                  {/* PLACEHOLDER: Re-enable PDF counter once Cloudflare R2 is configured
                  <div className="rounded-2xl bg-white/10 p-4">
                    <p className="text-2xl font-extrabold text-white">
                      {materialsRes?.meta?.total ?? materials.length}
                    </p>
                    <p className="text-xs text-slate-300 mt-1">PDFs</p>
                  </div> */}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. About preview */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16">
        <div className="rounded-3xl bg-white border border-slate-200 p-8 sm:p-10 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="max-w-2xl">
            <Badge tone="navy" className="mb-3">About the Educator</Badge>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              {portfolio?.full_name || 'Teaching Through Clear, Practical Resources'}
            </h2>
            <p className="mt-3 text-slate-600 leading-relaxed line-clamp-3">
              {portfolio?.biography ||
                'This platform brings together structured publications, embedded video walkthroughs, and concise reference PDFs designed to help learners build strong foundations step by step.'}
            </p>
          </div>
          <Link to="/about" className="shrink-0">
            <Button variant="secondary">
              View Full Portfolio <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        </div>
      </section>

      {/* 3. Featured courses */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">Featured Publications</h2>
            <p className="mt-1 text-slate-600">
              Organized into sections and guided stories for focused study.
            </p>
          </div>
          <Link
            to="/courses"
            className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:text-accent-600"
          >
            All publications <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {coursesLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : courses.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            title="No publications published yet"
            description="Check back soon — new structured publications are on the way."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {courses.map((c) => (
              <CourseCard key={c.id} course={c} />
            ))}
          </div>
        )}
      </section>

      {/* 4. Recent video lessons */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">Recent Video Stories</h2>
            <p className="mt-1 text-slate-600">
              Hover any video card to preview highlights, or click to watch the full story.
            </p>
          </div>
        </div>

        {lessonsLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </div>
        ) : lessons.length === 0 ? (
          <EmptyState
            icon={PlayCircle}
            title="No video stories published yet"
            description="Published video stories will appear here automatically."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {lessons.map((lesson) => (
              <RecentLessonCard key={lesson.id} lesson={lesson} />
            ))}
          </div>
        )}
      </section>

      {/* 5. Latest study materials — PLACEHOLDER: Commented out until Cloudflare R2 PDF storage is configured */}
      {/* <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 pb-20">
        <div className="flex items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-slate-900">
              Latest Study Materials
            </h2>
            <p className="mt-1 text-slate-600">Downloadable PDF notes, slides, and worksheets.</p>
          </div>
          <Link
            to="/materials"
            className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold text-navy-700 hover:text-accent-600"
          >
            All materials <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {materialsLoading ? (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 rounded-2xl bg-white border border-slate-200 animate-pulse" />
            ))}
          </div>
        ) : materials.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No study materials published yet"
            description="PDF notes and reference handouts will appear here once published."
          />
        ) : (
          <div className="space-y-3">
            {materials.map((m) => (
              <MaterialCard key={m.id} material={m} compact />
            ))}
          </div>
        )}
      </section> */}

      {/* 6. Contact CTA */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-20">
        <div className="rounded-3xl bg-gradient-to-r from-navy-900 to-accent-700 text-white p-8 sm:p-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 shadow-lg">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold">Have a question or collaboration idea?</h2>
            <p className="mt-2 text-slate-200 max-w-xl">
              Reach out about any publication topic, resource request, or academic opportunity.
            </p>
          </div>
          <Link to="/contact" className="shrink-0">
            <Button
              size="lg"
              variant="secondary"
              className="!bg-white !text-navy-900 !border-white hover:!bg-slate-100"
            >
              <Mail className="w-4 h-4" /> Get in Touch
            </Button>
          </Link>
        </div>
      </section>
    </div>
  );
}
