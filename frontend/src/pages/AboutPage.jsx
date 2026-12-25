import { useQuery } from '@tanstack/react-query';
import {
  Award,
  Briefcase,
  ExternalLink,
  GraduationCap,
  Mail,
  MapPin,
  Wrench,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, Button, ErrorState, LoadingSpinner } from '../components/common/UI';
import { getErrorMessage } from '../services/api';
import { portfolioApi } from '../services/queries';
import { getSocialLinkEntries, resolveMediaUrl } from '../utils/format';

export function AboutPage() {
  const { data: portfolio, isLoading, isError, error, refetch } = useQuery({
    queryKey: ['portfolio', 'public'],
    queryFn: portfolioApi.getPublic,
  });

  if (isLoading) return <LoadingSpinner label="Loading portfolio..." />;
  if (isError) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-16">
        <ErrorState message={getErrorMessage(error)} onRetry={refetch} />
      </div>
    );
  }

  const p = portfolio || {};
  const socialEntries = getSocialLinkEntries(p.social_links);
  const profileImageUrl = resolveMediaUrl(p.profile_image_url);

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-6 sm:space-y-10">
      {/* Header Card */}
      <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-10 shadow-xs">
        <div className="flex flex-col sm:flex-row gap-8 items-start">
          {profileImageUrl ? (
            <img
              src={profileImageUrl}
              alt={p.full_name || 'Profile'}
              className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl object-cover shadow-md ring-4 ring-navy-50 shrink-0"
            />
          ) : (
            <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-gradient-to-br from-navy-900 to-accent-600 text-white flex items-center justify-center shrink-0">
              <GraduationCap className="w-14 h-14" />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900">
              {p.full_name || 'About the Educator'}
            </h1>
            {p.headline && (
              <p className="mt-2 text-lg font-medium text-accent-700">{p.headline}</p>
            )}

            <div className="mt-4 flex flex-wrap items-center gap-4 text-sm text-slate-600">
              {p.location && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-navy-600" /> {p.location}
                </span>
              )}
              {p.email && (
                <a
                  href={`mailto:${p.email}`}
                  className="inline-flex items-center gap-1.5 hover:text-navy-800"
                >
                  <Mail className="w-4 h-4 text-navy-600" /> {p.email}
                </a>
              )}
            </div>

            {socialEntries.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {socialEntries.map(({ key, label, url }) => (
                  <a
                    key={key}
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-navy-50 hover:border-navy-200 hover:text-navy-900 transition-colors"
                  >
                    {label} <ExternalLink className="w-3 h-3" />
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        {p.biography && (
          <div className="mt-8 pt-8 border-t border-slate-100">
            <h2 className="text-lg font-bold text-slate-900 mb-3">Biography</h2>
            <p className="text-slate-700 leading-relaxed whitespace-pre-line">{p.biography}</p>
          </div>
        )}
      </section>

      {/* Skills */}
      {p.skills?.length > 0 && (
        <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-8 shadow-xs">
          <div className="flex items-center gap-2.5 mb-5">
            <Wrench className="w-5 h-5 text-accent-600" />
            <h2 className="text-xl font-bold text-slate-900">Skills & Focus Areas</h2>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {p.skills.map((skill, idx) => (
              <Badge key={idx} tone="navy" className="!px-3.5 !py-1.5 !text-sm">
                {skill}
              </Badge>
            ))}
          </div>
        </section>
      )}

      {/* Experience */}
      {p.experience?.length > 0 && (
        <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-8 shadow-xs">
          <div className="flex items-center gap-2.5 mb-6">
            <Briefcase className="w-5 h-5 text-accent-600" />
            <h2 className="text-xl font-bold text-slate-900">Experience</h2>
          </div>
          <div className="space-y-6">
            {p.experience.map((item, idx) => (
              <div key={idx} className="border-l-2 border-accent-500 pl-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-bold text-slate-900 text-base">{item.role}</h3>
                  {item.period && <span className="text-xs font-medium text-slate-500">{item.period}</span>}
                </div>
                <p className="text-sm font-semibold text-navy-700 mt-0.5">{item.organization}</p>
                {item.description && (
                  <p className="text-sm text-slate-600 mt-2 leading-relaxed">{item.description}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Education */}
      {p.education?.length > 0 && (
        <section className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-8 shadow-xs">
          <div className="flex items-center gap-2.5 mb-6">
            <GraduationCap className="w-5 h-5 text-accent-600" />
            <h2 className="text-xl font-bold text-slate-900">Education</h2>
          </div>
          <div className="space-y-5">
            {p.education.map((edu, idx) => (
              <div key={idx} className="border-l-2 border-navy-600 pl-5">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-bold text-slate-900">
                    {edu.degree}
                    {edu.field ? ` in ${edu.field}` : ''}
                  </h3>
                  {edu.period && <span className="text-xs font-medium text-slate-500">{edu.period}</span>}
                </div>
                <p className="text-sm font-semibold text-navy-700 mt-0.5">{edu.institution}</p>
                {edu.description && <p className="text-sm text-slate-600 mt-2">{edu.description}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Achievements */}
      {p.achievements?.length > 0 && (
        <section className="rounded-3xl bg-white border border-slate-200 p-8 shadow-xs">
          <div className="flex items-center gap-2.5 mb-6">
            <Award className="w-5 h-5 text-accent-600" />
            <h2 className="text-xl font-bold text-slate-900">Achievements & Certifications</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {p.achievements.map((ach, idx) => (
              <div key={idx} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-bold text-slate-900 text-sm">{ach.title}</h3>
                  {ach.year && <span className="text-xs font-semibold text-accent-700">{ach.year}</span>}
                </div>
                {ach.issuer && <p className="text-xs text-slate-600 mt-1">{ach.issuer}</p>}
                {ach.description && <p className="text-xs text-slate-500 mt-2">{ach.description}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <div className="text-center pt-4">
        <Link to="/contact">
          <Button variant="primary" size="lg">
            <Mail className="w-4 h-4" /> Contact Me
          </Button>
        </Link>
      </div>
    </div>
  );
}
