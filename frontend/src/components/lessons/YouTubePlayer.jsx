import { useState } from 'react';
import { AlertTriangle, ExternalLink } from 'lucide-react';

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;

export function YouTubePlayer({ videoId, title = 'Video Story' }) {
  const [showFallbackHelp, setShowFallbackHelp] = useState(false);

  if (!videoId || !VIDEO_ID_RE.test(videoId)) {
    return (
      <div className="aspect-video w-full rounded-2xl bg-slate-900 text-slate-200 flex flex-col items-center justify-center p-6 text-center">
        <AlertTriangle className="w-8 h-8 text-amber-400 mb-3" />
        <p className="font-semibold text-base">Video unavailable</p>
        <p className="text-sm text-slate-400 mt-1 max-w-md">
          This story does not currently have a valid embedded YouTube video ID.
        </p>
      </div>
    );
  }

  const embedUrl = `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`;
  const watchUrl = `https://www.youtube.com/watch?v=${videoId}`;

  return (
    <div className="space-y-2.5">
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-slate-950 shadow-lg border border-slate-200">
        <iframe
          src={embedUrl}
          title={title}
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className="absolute inset-0 h-full w-full border-0"
          onError={() => setShowFallbackHelp(true)}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 px-1">
        <button
          type="button"
          onClick={() => setShowFallbackHelp((s) => !s)}
          className="hover:text-slate-700 underline underline-offset-2 cursor-pointer"
        >
          Video not playing or embedding disabled?
        </button>
        {showFallbackHelp && (
          <div className="w-full mt-1 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900 flex flex-wrap items-center justify-between gap-3">
            <span>
              If this video is private, removed, or has embedding restricted by YouTube, it may not
              play inside the page.
            </span>
            <a
              href={watchUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 font-semibold text-amber-950 underline underline-offset-2"
            >
              Open on YouTube <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}
