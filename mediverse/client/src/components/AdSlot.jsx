import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ArrowRight, Sparkles } from 'lucide-react';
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

  const ctaContent = (
    <span className="inline-flex items-center gap-1.5 bg-brand-800 hover:bg-brand-900 text-white px-3.5 py-2 rounded-xl text-xs font-bold shadow-sm transition shrink-0">
      {active.cta_label || 'Explore Offer'} <ArrowRight className="w-3.5 h-3.5" />
    </span>
  );

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`relative rounded-2xl border border-sky-200/80 bg-gradient-to-r from-sky-50/90 via-white to-teal-50/70 shadow-sm overflow-hidden ${isCompact ? 'p-3.5' : 'p-4 sm:p-5'} ${className}`}
    >
      <div className={`flex ${isCompact ? 'flex-col gap-2.5' : 'flex-col sm:flex-row sm:items-center justify-between gap-4'}`}>
        <div className="flex items-center gap-3.5 min-w-0">
          {active.image_url && !isCompact && (
            <img
              src={active.image_url}
              alt={active.partner_name}
              className="w-16 h-14 sm:w-20 sm:h-16 rounded-xl object-cover border border-slate-200 shrink-0 bg-white"
            />
          )}
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 bg-white border border-sky-200 text-brand-800 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full">
                <Sparkles className="w-2.5 h-2.5 text-tealx-600" />
                {active.badge_text || 'Partner Spotlight'}
              </span>
              <span className="text-[11px] font-bold text-tealx-700 truncate">{active.partner_name}</span>
            </div>
            <div className={`${isCompact ? 'text-xs' : 'text-sm sm:text-base'} font-extrabold text-slate-900 leading-snug`}>
              {active.title}
            </div>
            {active.subtitle && (
              <p className="text-xs text-slate-600 line-clamp-2">{active.subtitle}</p>
            )}
          </div>
        </div>

        <div className={`flex items-center ${isCompact ? 'justify-between pt-1' : 'justify-between sm:justify-end gap-3'} shrink-0`}>
          {spotAds.length > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-label="Previous Partner Ad"
                onClick={() => setIdx((idx - 1 + spotAds.length) % spotAds.length)}
                className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <div className="flex items-center gap-1">
                {spotAds.map((s, i) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Ad ${i + 1}`}
                    onClick={() => setIdx(i)}
                    className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-4 bg-brand-800' : 'w-1.5 bg-slate-300'}`}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label="Next Partner Ad"
                onClick={() => setIdx((idx + 1) % spotAds.length)}
                className="p-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {isExt ? (
            <a href={target} target="_blank" rel="noreferrer" onClick={trackClick}>{ctaContent}</a>
          ) : (
            <Link to={target} onClick={trackClick}>{ctaContent}</Link>
          )}
        </div>
      </div>
    </div>
  );
}
