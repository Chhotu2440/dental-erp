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
    <span className={`inline-flex items-center justify-center gap-1.5 bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-slate-900 font-bold rounded-full shadow-sm transition shrink-0 ${isCompact ? 'w-full py-2 px-4 text-xs' : 'px-5 py-2.5 text-xs sm:text-sm'}`}>
      {active.cta_label || 'Shop Now'} <ArrowRight className="w-3.5 h-3.5" />
    </span>
  );

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`relative rounded-2xl bg-gradient-to-r from-sky-50/90 via-white to-amber-50/60 border border-slate-200 shadow-sm hover:shadow-md transition overflow-hidden ${isCompact ? 'p-3.5' : 'px-4 py-4 sm:px-6 sm:py-5'} ${className}`}
    >
      {/* Subtle Paytm/Flipkart-style top accent stripe */}
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#00BAF2] via-[#2874F0] to-[#FF9900]" />

      {/* Clean Amazon/Flipkart-style Sponsored corner label */}
      <span className="absolute top-2.5 right-3 text-[10px] font-medium text-slate-400">
        Sponsored
      </span>

      <div className={`flex ${isCompact ? 'flex-col gap-3' : 'flex-col md:flex-row md:items-center justify-between gap-4 pt-1'}`}>
        <div className="flex items-center gap-3.5 sm:gap-5 min-w-0 pr-14 sm:pr-0">
          {active.image_url && (
            <img
              src={active.image_url}
              alt={active.title}
              className={`${isCompact ? 'w-14 h-14 rounded-lg' : 'w-20 h-16 sm:w-36 sm:h-24 rounded-xl'} object-cover bg-white border border-slate-200 p-0.5 shadow-sm shrink-0`}
            />
          )}
          <div className="min-w-0 space-y-1">
            <h3 className={`${isCompact ? 'text-sm pr-12' : 'text-base sm:text-lg'} font-extrabold text-slate-900 leading-snug tracking-tight`}>
              {active.title}
            </h3>
            {active.subtitle && (
              <p className="text-xs sm:text-sm text-slate-600 line-clamp-2 max-w-2xl leading-relaxed">
                {active.subtitle}
              </p>
            )}
          </div>
        </div>

        <div className={`flex ${isCompact ? 'flex-col gap-2' : 'flex-wrap items-center justify-between md:justify-end gap-3'} shrink-0`}>
          {spotAds.length > 1 && (
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                aria-label="Previous Partner Ad"
                onClick={() => setIdx((idx - 1 + spotAds.length) % spotAds.length)}
                className="p-1.5 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 shadow-sm transition"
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
                    className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-5 bg-[#2874F0]' : 'w-1.5 bg-slate-300 hover:bg-slate-400'}`}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label="Next Partner Ad"
                onClick={() => setIdx((idx + 1) % spotAds.length)}
                className="p-1.5 rounded-full bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 shadow-sm transition"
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
