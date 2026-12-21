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
    <span className={`inline-flex items-center justify-center gap-2 bg-[#FFE500] hover:bg-[#FFF04D] text-slate-950 font-black rounded-full shadow-lg shadow-black/20 hover:scale-[1.03] active:scale-[0.99] transition shrink-0 ${isCompact ? 'w-full py-2.5 px-4 text-xs' : 'px-6 py-3 text-xs sm:text-sm'}`}>
      {active.cta_label || 'Grab Deal'} <ArrowRight className="w-4 h-4" />
    </span>
  );

  const carouselControls = spotAds.length > 1 && (
    <div className="flex items-center justify-center gap-2">
      <button
        type="button"
        aria-label="Previous Partner Ad"
        onClick={() => setIdx((idx - 1 + spotAds.length) % spotAds.length)}
        className="p-1.5 rounded-full bg-white/20 hover:bg-white/30 border border-white/25 text-white backdrop-blur-sm transition"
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
            className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-6 bg-[#FFE500]' : 'w-2 bg-white/40 hover:bg-white/70'}`}
          />
        ))}
      </div>
      <button
        type="button"
        aria-label="Next Partner Ad"
        onClick={() => setIdx((idx + 1) % spotAds.length)}
        className="p-1.5 rounded-full bg-white/20 hover:bg-white/30 border border-white/25 text-white backdrop-blur-sm transition"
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
        className={`group relative rounded-2xl bg-gradient-to-br from-[#2874F0] via-[#7C3AED] to-[#EC4899] text-white shadow-lg border border-white/20 overflow-hidden p-4 space-y-3 ${className}`}
      >
        <div className="pointer-events-none absolute -top-10 -right-10 w-32 h-32 rounded-full bg-[#FFE500]/25 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-10 -left-10 w-32 h-32 rounded-full bg-cyan-300/25 blur-2xl" />

        <div className="relative flex justify-end">
          <span className="text-[10px] font-medium text-white/75">Sponsored</span>
        </div>

        <div className="relative w-full h-40 rounded-xl bg-white border-2 border-white/80 shadow-md overflow-hidden flex items-center justify-center">
          <img
            src={bannerImg}
            alt={active.title}
            className={`w-full h-full transition-transform duration-300 group-hover:scale-105 ${isLocalWide ? 'object-cover' : 'object-contain p-3'}`}
          />
        </div>

        <div className="relative space-y-1">
          <h3 className="text-sm sm:text-base font-black text-white leading-snug drop-shadow-sm">
            {active.title}
          </h3>
          {active.subtitle && (
            <p className="text-xs text-white/90 line-clamp-2 leading-relaxed">
              {active.subtitle}
            </p>
          )}
        </div>

        <div className="relative flex flex-col gap-2.5 pt-1">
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
      className={`group relative rounded-2xl bg-gradient-to-r from-[#2874F0] via-[#7C3AED] to-[#F97316] text-white shadow-lg border border-white/20 overflow-hidden ${className}`}
    >
      {/* Decorative funky sale glow blobs */}
      <div className="pointer-events-none absolute -top-12 right-12 w-48 h-48 rounded-full bg-[#FFE500]/25 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-16 left-1/3 w-56 h-56 rounded-full bg-cyan-300/20 blur-3xl" />

      <div className="relative grid md:grid-cols-12 items-stretch min-h-[210px] sm:min-h-[240px]">
        <div className="md:col-span-5 p-3 sm:p-4 flex items-center justify-center">
          <div className="w-full h-44 sm:h-52 md:h-full min-h-[190px] rounded-xl bg-white border-2 border-white/90 shadow-xl overflow-hidden flex items-center justify-center transition-transform duration-300 group-hover:scale-[1.02]">
            <img
              src={bannerImg}
              alt={active.title}
              className={`w-full h-full ${isLocalWide ? 'object-cover' : 'object-contain p-4'}`}
            />
          </div>
        </div>

        <div className="md:col-span-7 p-5 sm:p-7 flex flex-col justify-between gap-4 relative">
          <span className="absolute top-3 right-4 text-[10px] font-medium text-white/75">
            Sponsored
          </span>

          <div className="space-y-2 pr-14 sm:pr-16">
            <h3 className="text-xl sm:text-2xl lg:text-[26px] font-black text-white leading-tight tracking-tight drop-shadow-sm">
              {active.title}
            </h3>
            {active.subtitle && (
              <p className="text-xs sm:text-sm text-white/90 line-clamp-3 max-w-2xl leading-relaxed">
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
