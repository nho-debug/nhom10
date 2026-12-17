import React, { useEffect, useState } from 'react';

const USAGE_CARDS = [
  {
    key: 'Văn phòng',
    title: 'Văn phòng',
    subtitle: 'Bền bỉ • Pin lâu • Giá tốt',
    badge: 'Học tập & Office',
  },
  {
    key: 'Gaming',
    title: 'Gaming',
    subtitle: 'RTX Series • Màn 144Hz+',
    badge: 'Hiệu năng cao',
  },
  {
    key: 'Đồ họa',
    title: 'Đồ họa',
    subtitle: 'Màn chuẩn màu • Render mượt',
    badge: 'Kỹ thuật & Creator',
  },
  {
    key: 'Mỏng nhẹ',
    title: 'Mỏng nhẹ',
    subtitle: 'Dưới 1.4kg • Di động',
    badge: 'Doanh nhân & Ultrabook',
  },
];

function getRemainingSeconds(endAt) {
  if (endAt) {
    const target = new Date(endAt).getTime();
    if (!Number.isFinite(target)) return 0;
    return Math.max(0, Math.floor((target - Date.now()) / 1000));
  }
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(23, 59, 59, 999);
  return Math.max(0, Math.floor((midnight.getTime() - now.getTime()) / 1000));
}

function formatHMS(totalSeconds) {
  const hrs = String(Math.floor(totalSeconds / 3600)).padStart(2, '0');
  const mins = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0');
  const secs = String(totalSeconds % 60).padStart(2, '0');
  return { hrs, mins, secs };
}

export default function FlashSaleBanner({
  banners = [],
  flashSale = { active: false, title: 'FLASH SALE HÔM NAY', endAt: null },
  selectedUsage,
  onSelectUsage,
  onExploreFlashSale,
}) {
  const [slideIndex, setSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [countdown, setCountdown] = useState(() => getRemainingSeconds(flashSale?.endAt));

  const activeBanners = Array.isArray(banners) ? banners.filter((b) => b?.image_url) : [];

  useEffect(() => {
    setSlideIndex(0);
  }, [activeBanners.length]);

  useEffect(() => {
    if (activeBanners.length <= 1 || isPaused) return undefined;
    const timer = setInterval(() => {
      setSlideIndex((prev) => (prev + 1) % activeBanners.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [activeBanners.length, isPaused]);

  useEffect(() => {
    setCountdown(getRemainingSeconds(flashSale?.endAt));
    if (!flashSale?.active) return undefined;
    const timer = setInterval(() => {
      setCountdown(getRemainingSeconds(flashSale?.endAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [flashSale?.active, flashSale?.endAt]);

  const isFlashSaleVisible =
    Boolean(flashSale?.active) && (!flashSale?.endAt || countdown > 0);
  const { hrs, mins, secs } = formatHMS(countdown);
  const currentSlide = activeBanners[slideIndex] || null;

  return (
    <div className="space-y-5">
      {activeBanners.length > 0 && (
        <section
          className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 shadow-lg group"
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
        >
          <div className="relative h-[200px] sm:h-[280px] lg:h-[340px] w-full">
            {currentSlide?.link_url ? (
              <a href={currentSlide.link_url} className="block w-full h-full">
                <img
                  src={currentSlide.image_url}
                  alt={currentSlide.title || 'Banner quảng cáo'}
                  className="w-full h-full object-cover transition-all duration-500"
                />
              </a>
            ) : (
              <img
                src={currentSlide?.image_url}
                alt={currentSlide?.title || 'Banner quảng cáo'}
                className="w-full h-full object-cover transition-all duration-500"
              />
            )}

            {(currentSlide?.title || currentSlide?.subtitle) && (
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/85 via-slate-950/40 to-transparent p-5 sm:p-7 text-white pointer-events-none">
                {currentSlide.title && (
                  <h2 className="text-lg sm:text-2xl lg:text-3xl font-bold leading-tight">
                    {currentSlide.title}
                  </h2>
                )}
                {currentSlide.subtitle && (
                  <p className="text-xs sm:text-sm text-slate-200 mt-1 max-w-2xl">
                    {currentSlide.subtitle}
                  </p>
                )}
              </div>
            )}
          </div>

          {activeBanners.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Banner trước"
                onClick={() =>
                  setSlideIndex((prev) => (prev - 1 + activeBanners.length) % activeBanners.length)
                }
                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center text-lg transition opacity-80 group-hover:opacity-100"
              >
                ‹
              </button>
              <button
                type="button"
                aria-label="Banner tiếp theo"
                onClick={() => setSlideIndex((prev) => (prev + 1) % activeBanners.length)}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-black/45 hover:bg-black/70 text-white flex items-center justify-center text-lg transition opacity-80 group-hover:opacity-100"
              >
                ›
              </button>

              <div className="absolute bottom-3 right-4 flex items-center gap-1.5">
                {activeBanners.map((slide, idx) => (
                  <button
                    key={slide.id || idx}
                    type="button"
                    aria-label={`Chuyển đến banner ${idx + 1}`}
                    onClick={() => setSlideIndex(idx)}
                    className={`h-2 rounded-full transition-all ${
                      idx === slideIndex ? 'w-6 bg-white' : 'w-2 bg-white/50 hover:bg-white/80'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </section>
      )}

      {isFlashSaleVisible && (
        <section className="rounded-xl bg-gradient-to-r from-[#0B132B] via-[#132145] to-[#0B132B] text-white px-4 py-3 sm:px-6 sm:py-3.5 border border-slate-800 shadow flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600 text-white text-xs font-bold uppercase tracking-wide">
              ⚡ {flashSale.title || 'FLASH SALE HÔM NAY'}
            </span>
            <span className="text-xs sm:text-sm text-slate-200">
              Ưu đãi giới hạn theo từng mẫu laptop — giảm giá trực tiếp trên giá bán
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-xs text-slate-300 tabular-nums">
              <span>Kết thúc sau:</span>
              <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700 font-mono font-bold text-white">
                {hrs}
              </span>
              <span>:</span>
              <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700 font-mono font-bold text-white">
                {mins}
              </span>
              <span>:</span>
              <span className="px-2 py-1 rounded bg-slate-800 border border-slate-700 font-mono font-bold text-white">
                {secs}
              </span>
            </div>
            <button
              type="button"
              onClick={onExploreFlashSale}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-semibold transition"
            >
              Xem ưu đãi Săn sale →
            </button>
          </div>
        </section>
      )}

      <section>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-base sm:text-lg font-bold text-slate-900">Chọn Laptop theo nhu cầu</h2>
          {selectedUsage && (
            <button
              type="button"
              onClick={() => onSelectUsage('')}
              className="text-xs font-medium text-blue-600 hover:underline"
            >
              Xem tất cả nhu cầu
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {USAGE_CARDS.map((item) => {
            const active = selectedUsage === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectUsage(active ? '' : item.key)}
                className={`text-left rounded-xl border p-4 transition ${
                  active
                    ? 'bg-blue-50 border-blue-600 ring-2 ring-blue-100'
                    : 'bg-white border-slate-200 hover:border-blue-400 hover:shadow-sm'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-sm sm:text-base text-slate-900">{item.title}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {item.badge}
                  </span>
                </div>
                <p className="text-xs text-slate-500 mt-1.5">{item.subtitle}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
