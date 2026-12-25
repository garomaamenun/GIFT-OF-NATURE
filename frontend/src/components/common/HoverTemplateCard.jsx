import { useRef } from 'react';
import { Link } from 'react-router-dom';

/**
 * Interactive card link with smooth pointer-tracked 3D tilt, lift, and radial glow.
 * Uses CSS custom properties directly on the DOM node to avoid React re-renders.
 */
export function HoverTemplateCard({
  to,
  className = '',
  children,
  maxTilt = 5,
  onMouseEnter,
  onMouseLeave,
}) {
  const cardRef = useRef(null);

  const handleMouseMove = (e) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const tiltY = (px - 0.5) * maxTilt * 2;
    const tiltX = (0.5 - py) * maxTilt * 2;

    el.style.setProperty('--tilt-x', `${tiltX.toFixed(2)}deg`);
    el.style.setProperty('--tilt-y', `${tiltY.toFixed(2)}deg`);
    el.style.setProperty('--glow-x', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--glow-y', `${(py * 100).toFixed(1)}%`);
  };

  const handleMouseLeave = (e) => {
    const el = cardRef.current;
    if (el) {
      el.style.setProperty('--tilt-x', '0deg');
      el.style.setProperty('--tilt-y', '0deg');
    }
    if (onMouseLeave) onMouseLeave(e);
  };

  return (
    <Link
      ref={cardRef}
      to={to}
      onMouseEnter={onMouseEnter}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      className={`hover-tilt-card group relative overflow-hidden ${className}`}
    >
      <div aria-hidden="true" className="hover-tilt-glow absolute inset-0 z-10" />
      {children}
    </Link>
  );
}
