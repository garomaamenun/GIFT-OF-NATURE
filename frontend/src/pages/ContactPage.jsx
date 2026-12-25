import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Check,
  Copy,
  Globe,
  GraduationCap,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  PlayCircle,
  Send,
  Sparkles,
  Video,
} from 'lucide-react';
import { portfolioApi } from '../services/queries';
import { getSocialLinkEntries, resolveMediaUrl } from '../utils/format';

const CHANNEL_STYLES = {
  telegram: {
    label: 'Telegram',
    subtitle: 'Quick chat & channel updates',
    icon: Send,
    iconBg: 'bg-sky-500 text-white',
    ring: 'hover:border-sky-400/70 hover:shadow-sky-100',
    badge: 'bg-sky-50 text-sky-700 border-sky-200',
    action: 'Open Telegram',
  },
  youtube: {
    label: 'YouTube',
    subtitle: 'Watch video stories & tutorials',
    icon: PlayCircle,
    iconBg: 'bg-red-500 text-white',
    ring: 'hover:border-red-400/70 hover:shadow-red-100',
    badge: 'bg-red-50 text-red-700 border-red-200',
    action: 'Visit Channel',
  },
  tiktok: {
    label: 'TikTok',
    subtitle: 'Short clips & bite-sized tips',
    icon: Video,
    iconBg: 'bg-slate-900 text-white',
    ring: 'hover:border-slate-500/70 hover:shadow-slate-200',
    badge: 'bg-slate-100 text-slate-800 border-slate-200',
    action: 'Follow on TikTok',
  },
  facebook: {
    label: 'Facebook',
    subtitle: 'Posts, updates & community',
    icon: Globe,
    iconBg: 'bg-blue-600 text-white',
    ring: 'hover:border-blue-400/70 hover:shadow-blue-100',
    badge: 'bg-blue-50 text-blue-700 border-blue-200',
    action: 'Open Page',
  },
};

function extractHandle(url) {
  if (!url) return '';
  try {
    const parsed = new URL(url);
    const cleaned = parsed.pathname.replace(/^\/+|\/+$/g, '');
    if (!cleaned) return parsed.hostname.replace(/^www\./, '');
    const segment = cleaned.split('/')[0];
    return segment.startsWith('@') ? segment : `@${segment}`;
  } catch {
    return url;
  }
}

function CopyButton({ value, label }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback for older browsers / non-HTTPS contexts
      const el = document.createElement('textarea');
      el.value = value;
      el.style.position = 'fixed';
      el.style.opacity = '0';
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand('copy');
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      } finally {
        el.remove();
      }
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={`Copy ${label}`}
      className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-all cursor-pointer ${
        copied
          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
          : 'border-slate-200 bg-white text-slate-700 hover:border-navy-300 hover:bg-slate-50'
      }`}
    >
      {copied ? (
        <>
          <Check className="w-3.5 h-3.5" /> Copied
        </>
      ) : (
        <>
          <Copy className="w-3.5 h-3.5" /> Copy
        </>
      )}
    </button>
  );
}

export function ContactPage() {
  const { data: portfolio } = useQuery({
    queryKey: ['portfolio', 'public'],
    queryFn: portfolioApi.getPublic,
  });

  const email = portfolio?.email?.trim() || '';
  const phone = portfolio?.social_links?.phone?.trim() || '';
  const location = portfolio?.location?.trim() || '';
  const socialEntries = getSocialLinkEntries(portfolio?.social_links);
  const profileImageUrl = resolveMediaUrl(portfolio?.profile_image_url);
  const hasAnyDirect = Boolean(email || phone || location);
  const hasAnyChannel = socialEntries.length > 0;

  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8 sm:space-y-10">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-navy-950 via-navy-900 to-accent-700 text-white p-6 sm:p-10 shadow-xl">
        <div className="absolute -top-20 -right-16 w-64 h-64 rounded-full bg-teal-400/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-sky-400/15 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col sm:flex-row sm:items-center gap-6">
          {profileImageUrl ? (
            <img
              src={profileImageUrl}
              alt={portfolio?.full_name || 'Profile'}
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover ring-4 ring-white/15 shadow-lg shrink-0"
            />
          ) : (
            <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0">
              <GraduationCap className="w-10 h-10 text-teal-200" />
            </div>
          )}

          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 border border-white/20 px-3 py-1 text-xs font-semibold text-teal-200 mb-3">
              <Sparkles className="w-3.5 h-3.5" /> Direct Contact
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight">
              Let&apos;s Connect
            </h1>
            <p className="mt-2 text-slate-200 text-sm sm:text-base max-w-2xl leading-relaxed">
              Reach out directly via email, phone, Telegram, or follow along on social channels for
              new publications, stories, and updates.
            </p>
          </div>
        </div>
      </section>

      {/* Direct Contact Cards (Email, Phone, Location) */}
      {hasAnyDirect && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">Reach Me Directly</h2>
            <span className="text-xs font-medium text-slate-500">Tap to open or copy</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {email && (
              <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-accent-500/70 hover:shadow-md transition-all flex flex-col justify-between gap-5">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-accent-500 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                    <Mail className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-accent-700">
                      Email
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5 break-all">{email}</p>
                    <p className="text-xs text-slate-500 mt-1">Best for detailed questions</p>
                  </div>
                </div>
                <div className="flex items-center justify-end">
                  <CopyButton value={email} label="email address" />
                </div>
              </div>
            )}

            {phone && (
              <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-emerald-500/70 hover:shadow-md transition-all flex flex-col justify-between gap-5">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-emerald-500 to-green-600 text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                    <Phone className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                      Phone
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5 break-all">{phone}</p>
                    <p className="text-xs text-slate-500 mt-1">Call or text directly</p>
                  </div>
                </div>
                <div className="flex items-center justify-end">
                  <CopyButton value={phone} label="phone number" />
                </div>
              </div>
            )}

            {location && (
              <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-navy-300 hover:shadow-md transition-all flex flex-col justify-between gap-5">
                <div className="flex items-start gap-3.5 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-navy-800 to-navy-950 text-white flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform">
                    <MapPin className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold uppercase tracking-wider text-navy-700">
                      Location
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-0.5">{location}</p>
                    <p className="text-xs text-slate-500 mt-1">Available online worldwide</p>
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <MessageCircle className="w-3.5 h-3.5 text-accent-600" />
                  Happy to connect remotely
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Social & Messaging Channels */}
      {hasAnyChannel && (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-slate-900">Social & Messaging Channels</h2>
            <span className="text-xs font-medium text-slate-500">
              {socialEntries.length} {socialEntries.length === 1 ? 'channel' : 'channels'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {socialEntries.map(({ key, label, url }) => {
              const style = CHANNEL_STYLES[key] || {
                label,
                subtitle: 'Connect online',
                icon: Globe,
                iconBg: 'bg-navy-900 text-white',
                ring: 'hover:border-navy-400 hover:shadow-slate-200',
                badge: 'bg-slate-100 text-slate-700 border-slate-200',
                action: `Open ${label}`,
              };
              const Icon = style.icon;
              const handle = extractHandle(url);

              return (
                <a
                  key={key}
                  href={url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`group rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:shadow-lg hover:-translate-y-0.5 transition-all flex items-center justify-between gap-4 ${style.ring}`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div
                      className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow-sm group-hover:scale-105 transition-transform ${style.iconBg}`}
                    >
                      <Icon className="w-6 h-6" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-slate-900 text-base">{style.label}</h3>
                        {handle && (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold truncate max-w-[160px] ${style.badge}`}
                          >
                            {handle}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-1">{style.subtitle}</p>
                    </div>
                  </div>
                  <span className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-200 text-slate-500 group-hover:bg-navy-900 group-hover:border-navy-900 group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                    <ArrowUpRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      )}

      {/* Empty fallback if no contact details configured yet */}
      {!hasAnyDirect && !hasAnyChannel && (
        <section className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 flex items-center justify-center mx-auto mb-3">
            <Mail className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-900">Contact details coming soon</h2>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Email, phone, Telegram, and social links will appear here once added in the admin
            portfolio settings.
          </p>
        </section>
      )}

      {/* PLACEHOLDER: Contact form (SMTP email sending) is hidden for now.
          Re-enable when SMTP credentials are configured in backend/.env. */}
    </div>
  );
}
