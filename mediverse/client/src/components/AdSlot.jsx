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
  const bannerImg = active.image_url || '/hero-mediverse.jpg';
  const isLocalWide = bannerImg.startsWith('/');

  const ctaButton = (
    <span className={`inline-flex items-center justify-center gap-2 bg-[#FFD814] hover:bg-[#F7CA00] border border-[#FCD200] text-slate-900 font-bold rounded-full shadow-sm transition shrink-0 ${isCompact ? 'w-full py-2.5 px-4 text-xs' : 'px-6 py-3 text-xs sm:text-sm'}`}>
      {active.cta_label || 'Shop Now'} <ArrowRight className="w-4 h-4" />
    </span>
  );

  const carouselControls = spotAds.length > 1 && (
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
            className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-6 bg-[#2874F0]' : 'w-2 bg-slate-300 hover:bg-slate-400'}`}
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
  );

  if (isCompact) {
    return (
      <div
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        className={`relative rounded-2xl bg-gradient-to-b from-sky-50/80 via-white to-amber-50/50 border border-slate-200 shadow-sm hover:shadow-md transition overflow-hidden p-4 space-y-3 ${className}`}
      >
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#00BAF2] via-[#2874F0] to-[#FF9900]" />
        <div className="flex justify-end pt-0.5">
          <span className="text-[10px] font-medium text-slate-400">Sponsored</span>
        </div>
        <div className="w-full h-40 rounded-xl bg-white border border-slate-200 overflow-hidden flex items-center justify-center">
          <img
            src={bannerImg}
            alt={active.title}
            className={`w-full h-full ${isLocalWide ? 'object-cover' : 'object-contain p-3'}`}
          />
        </div>
        <div className="space-y-1">
          <h3 className="text-sm sm:text-base font-extrabold text-slate-900 leading-snug">
            {active.title}
          </h3>
          {active.subtitle && (
            <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
              {active.subtitle}
            </p>
          )}
        </div>
        <div className="flex flex-col gap-2.5 pt-1">
          {carouselControls}
          {isExt ? (
            <a href={target} target="_blank" rel="noreferrer" onClick={trackClick} className="w-full">{ctaButton}</a>
          ) : (
            <Link to={target} onClick={trackClick} className="w-full">{ctaButton}</Link>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className={`relative rounded-2xl bg-gradient-to-r from-sky-50/90 via-white to-amber-50/60 border border-slate-200 shadow-sm hover:shadow-md transition overflow-hidden ${className}`}
    >
      <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#00BAF2] via-[#2874F0] to-[#FF9900] z-10" />

      <div className="grid md:grid-cols-12 items-stretch min-h-[210px] sm:min-h-[235px]">
        <div className="md:col-span-5 bg-white border-b md:border-b-0 md:border-r border-slate-200/80 overflow-hidden flex items-center justify-center h-48 sm:h-56 md:h-auto">
          <img
            src={bannerImg}
            alt={active.title}
            className={`w-full h-full ${isLocalWide ? 'object-cover' : 'object-contain p-4'}`}
          />
        </div>

        <div className="md:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-4 relative">
          <span className="absolute top-3 right-4 text-[10px] font-medium text-slate-400">
            Sponsored
          </span>

          <div className="space-y-2 pr-14 sm:pr-16">
            <h3 className="text-lg sm:text-2xl font-extrabold text-slate-900 leading-snug tracking-tight">
              {active.title}
            </h3>
            {active.subtitle && (
              <p className="text-xs sm:text-sm text-slate-600 line-clamp-3 max-w-2xl leading-relaxed">
                {active.subtitle}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            {isExt ? (
              <a href={target} target="_blank" rel="noreferrer" onClick={trackClick}>{ctaButton}</a>
            ) : (
              <Link to={target} onClick={trackClick}>{ctaButton}</Link>
            )}
            {carouselControls}
          </div>
        </div>
      </div>
    </div>
  );
}
