import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';

export default function AdSlot({ spot, variant = 'banner', className = '' }) {
  const { homeData } = useStore();
  const [idx, setIdx] = useState(0);
  const [paused, setPaused] = useState(false);

  const cfg = homeData?.adsConfig;
  const allAds = homeData?.partnerAds || [];
  const spotAds = (cfg?.enabled !== false && cfg?.spots?.[spot] !== false)
    ? allAds.filter((a) => a.spot === spot)
    : [];

  useEffect(() => {
    setIdx(0);
  }, [spot, spotAds.length]);

  useEffect(() => {
    if (spotAds.length <= 1 || paused) return undefined;
    const timer = setInterval(() => {
      setIdx((prev) => (prev + 1) % spotAds.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [spotAds.length, paused]);

  const active = spotAds[idx] || spotAds[0];

  useEffect(() => {
    if (!active?.id) return;
    fetch(`/api/ads/${active.id}/view`, { method: 'POST' }).catch(() => {});
  }, [active?.id]);

  if (!active) return null;

  const trackClick = () => {
    fetch(`/api/ads/${active.id}/click`, { method: 'POST' }).catch(() => {});
  };

  const isCompact = variant === 'compact';
  const target = active.target_url || '/shop';
  const isExt = /^https?:\/\//i.test(target);

  const ctaButton = (
    <span className={`inline-flex items-center justify-center gap-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold rounded-xl shadow-md transition shrink-0 ${isCompact ? 'w-full py-2.5 px-4 text-xs' : 'px-5 py-3 text-xs sm:text-sm'}`}>
      {active.cta_label || 'Explore Offer'} <ArrowRight className="w-4 h-4" />
    </span>
  );

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`relative rounded-2xl bg-gradient-to-r from-slate-900 via-brand-900 to-tealx-700 text-white shadow-lg border border-brand-800/60 overflow-hidden ${isCompact ? 'p-4' : 'p-5 sm:p-6'} ${className}`}
    >
      {/* Subtle Sponsored Micro-Indicator */}
      <span className="absolute top-2.5 right-3 text-[10px] font-semibold uppercase tracking-wider text-sky-200/75">
        Sponsored
      </span>

      <div className={`flex ${isCompact ? 'flex-col gap-3' : 'flex-col md:flex-row md:items-center justify-between gap-5'}`}>
        <div className="flex items-center gap-4 min-w-0 pr-12 sm:pr-0">
          {active.image_url && !isCompact && (
            <img
              src={active.image_url}
              alt={active.title}
              className="w-24 h-16 sm:w-36 sm:h-24 rounded-xl object-cover border border-white/20 shadow shrink-0 bg-white/10"
            />
          )}
          <div className="min-w-0 space-y-1.5">
            <h3 className={`${isCompact ? 'text-sm pr-12' : 'text-base sm:text-xl'} font-extrabold text-white leading-snug tracking-tight`}>
              {active.title}
            </h3>
            {active.subtitle && (
              <p className="text-xs sm:text-sm text-sky-100/90 line-clamp-2 max-w-2xl leading-relaxed">
                {active.subtitle}
              </p>
            )}
          </div>
        </div>

        <div className={`flex ${isCompact ? 'flex-col gap-2.5' : 'flex-wrap items-center justify-between md:justify-end gap-3'} shrink-0`}>
          {spotAds.length > 1 && (
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                aria-label="Previous Partner Ad"
                onClick={() => setIdx((idx - 1 + spotAds.length) % spotAds.length)}
                className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1.5">
                {spotAds.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Ad ${i + 1}`}
                    onClick={() => setIdx(i)}
                    className={`h-2 rounded-full transition-all ${i === idx ? 'w-5 bg-amber-400' : 'w-2 bg-white/35 hover:bg-white/60'}`}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label="Next Partner Ad"
                onClick={() => setIdx((idx + 1) % spotAds.length)}
                className="p-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white transition"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {isExt ? (
            <a href={target} target="_blank" rel="noreferrer" onClick={trackClick} className={isCompact ? 'w-full' : ''}>{ctaButton}</a>
          ) : (
            <Link to={target} onClick={trackClick} className={isCompact ? 'w-full' : ''}>{ctaButton}</Link>
          )}
        </div>
      </div>
    </div>
  );
}
