import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpenText, PlayCircle } from 'lucide-react';
import { formatDuration } from '../../utils/format';

const VIDEO_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const CLIP_DURATION_MS = 5500;
const HOVER_DELAY_MS = 260;

function getPreviewSegments(durationSeconds) {
  if (durationSeconds && durationSeconds >= 90) {
    return [
      Math.max(5, Math.floor(durationSeconds * 0.12)),
      Math.floor(durationSeconds * 0.45),
      Math.floor(durationSeconds * 0.74),
    ];
  }
  if (durationSeconds && durationSeconds >= 30) {
    return [
      Math.max(2, Math.floor(durationSeconds * 0.15)),
      Math.floor(durationSeconds * 0.55),
    ];
  }
  return [0, 25, 55];
}

function formatClipTimestamp(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${String(rem).padStart(2, '0')}`;
}

/**
 * Interactive video thumbnail that plays muted highlight clips from the YouTube video
 * on mouse hover, cycling smoothly through different parts of the video.
 * Keeps pointer-events-none on the iframe so clicking the parent link always navigates.
 */
export function LessonHoverPreview({
  videoId,
  thumbnailUrl,
  title = 'Video preview',
  durationSeconds,
  hovered = false,
  className = '',
  notesPreview = '',
}) {
  const [active, setActive] = useState(false);
  const [clipIndex, setClipIndex] = useState(0);
  const [frameReady, setFrameReady] = useState(false);
  const hoverTimerRef = useRef(null);

  const validId = videoId && VIDEO_ID_RE.test(videoId) ? videoId : null;
  const segments = useMemo(() => getPreviewSegments(durationSeconds), [durationSeconds]);
  const durationLabel = formatDuration(durationSeconds);
  const resolvedThumb =
    thumbnailUrl || (validId ? `https://img.youtube.com/vi/${validId}/hqdefault.jpg` : null);

  // Brief hover delay so quickly sweeping across cards doesn't spawn unnecessary iframes
  useEffect(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }

    if (!hovered || !validId) {
      setActive(false);
      setClipIndex(0);
      setFrameReady(false);
      return undefined;
    }

    hoverTimerRef.current = setTimeout(() => {
      setClipIndex(0);
      setFrameReady(false);
      setActive(true);
    }, HOVER_DELAY_MS);

    return () => {
      if (hoverTimerRef.current) {
        clearTimeout(hoverTimerRef.current);
        hoverTimerRef.current = null;
      }
    };
  }, [hovered, validId]);

  // Cycle through highlight parts of the video every CLIP_DURATION_MS while hovered
  useEffect(() => {
    if (!active || segments.length <= 1) return undefined;
    const interval = setInterval(() => {
      setClipIndex((prev) => (prev + 1) % segments.length);
    }, CLIP_DURATION_MS);
    return () => clearInterval(interval);
  }, [active, segments.length]);

  const currentStart = segments[clipIndex] ?? 0;
  const embedSrc = useMemo(() => {
    if (!active || !validId) return null;
    const params = new URLSearchParams({
      autoplay: '1',
      mute: '1',
      controls: '0',
      modestbranding: '1',
      rel: '0',
      playsinline: '1',
      disablekb: '1',
      iv_load_policy: '3',
      start: String(currentStart),
    });
    return `https://www.youtube-nocookie.com/embed/${validId}?${params.toString()}`;
  }, [active, validId, currentStart]);

  return (
    <div className={`relative aspect-video bg-slate-900 overflow-hidden ${className}`}>
      {resolvedThumb ? (
        <img
          src={resolvedThumb}
          alt={title}
          loading="lazy"
          className={`w-full h-full object-cover transition-transform duration-500 ease-out ${
            hovered ? 'scale-105' : 'scale-100'
          } ${active && frameReady ? 'opacity-0' : 'opacity-95'}`}
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center gap-2 bg-gradient-to-br from-navy-950 via-navy-900 to-teal-950 p-4 text-center">
          <span className="w-11 h-11 rounded-2xl bg-white/10 border border-white/15 text-teal-300 flex items-center justify-center">
            <BookOpenText className="w-5 h-5" />
          </span>
          <span className="text-[11px] font-bold uppercase tracking-wider text-teal-200/90">
            Study Notes
          </span>
        </div>
      )}

      {/* Muted autoplaying clip preview iframe */}
      {active && embedSrc && (
        <iframe
          key={`${validId}-${clipIndex}`}
          src={embedSrc}
          title={`Preview clip of ${title}`}
          allow="autoplay; encrypted-media; picture-in-picture"
          referrerPolicy="strict-origin-when-cross-origin"
          loading="eager"
          onLoad={() => setFrameReady(true)}
          tabIndex={-1}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 w-full h-full border-0 scale-[1.12] bg-slate-950 transition-opacity duration-300"
          style={{ opacity: frameReady ? 1 : 0 }}
        />
      )}

      {/* Center play affordance when video exists and not actively playing clip */}
      {validId && (
        <div
          className={`absolute inset-0 flex items-center justify-center transition-opacity duration-300 pointer-events-none ${
            active && frameReady
              ? 'opacity-0'
              : hovered
                ? 'bg-slate-950/20 opacity-100'
                : 'bg-slate-950/30 opacity-100'
          }`}
        >
          <span
            className={`w-11 h-11 rounded-full bg-white/95 text-navy-900 flex items-center justify-center shadow-lg transition-transform duration-300 ${
              hovered ? 'scale-110' : 'scale-100'
            }`}
          >
            <PlayCircle className="w-6 h-6" />
          </span>
        </div>
      )}

      {/* Live clip indicator badge */}
      {active && (
        <div className="pointer-events-none absolute top-2 left-2 flex items-center gap-1.5 rounded-full bg-slate-950/85 backdrop-blur-xs border border-white/15 px-2.5 py-1 text-[10px] font-bold text-white shadow-md">
          <span className="preview-live-dot h-1.5 w-1.5 rounded-full bg-teal-400" />
          <span>
            Clip {clipIndex + 1}/{segments.length} · {formatClipTimestamp(currentStart)}
          </span>
        </div>
      )}

      {/* Duration badge */}
      {durationLabel && (
        <span className="pointer-events-none absolute top-2 right-2 rounded bg-slate-950/80 text-white text-[11px] font-semibold px-2 py-0.5">
          {durationLabel}
        </span>
      )}

      {/* Optional notes preview overlay on hover (kept subtle while clip plays) */}
      {notesPreview && (
        <div
          className={`pointer-events-none absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-navy-950/95 via-navy-950/75 to-transparent text-white transition-transform duration-300 ease-out ${
            hovered ? 'translate-y-0' : 'translate-y-full'
          }`}
        >
          <p className="text-[10px] font-semibold text-teal-300 uppercase tracking-wider">
            Notes Preview
          </p>
          <p className="text-xs text-slate-100 line-clamp-2 mt-0.5">{notesPreview}</p>
        </div>
      )}

      {/* Segment progress track */}
      {active && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-1 bg-white/20">
          <div
            key={`bar-${clipIndex}`}
            className="preview-progress-bar h-full w-full bg-gradient-to-r from-teal-400 to-accent-500"
          />
        </div>
      )}
    </div>
  );
}
