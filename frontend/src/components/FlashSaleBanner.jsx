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

function getSecondsUntilMidnight() {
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
  selectedUsage,
  onSelectUsage,
  onExploreFlashSale,
}) {
  const [countdown, setCountdown] = useState(getSecondsUntilMidnight);

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown(getSecondsUntilMidnight());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const { hrs, mins, secs } = formatHMS(countdown);

  return (
    <div className="space-y-5">
      <section className="rounded-2xl bg-[#0B132B] text-white p-6 sm:p-8 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-6 border border-slate-800 shadow-lg">
        <div className="space-y-3 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-red-600 text-white text-xs font-bold uppercase tracking-wide">
              FLASH SALE HÔM NAY
            </span>
            <span className="inline-block px-3 py-1 rounded-full bg-blue-600/30 border border-blue-400/40 text-sky-300 text-xs font-semibold">
              Chính hãng • Bảo hành 24T • VietQR tự động
            </span>
          </div>

          <h1 className="text-2xl sm:text-4xl font-bold leading-tight">
            Sắm Laptop Đỉnh Cấp — <span className="text-sky-400">Giảm Sốc Đến 15%</span>
          </h1>
          <p className="text-sm text-slate-300">
            Nhập mã <span className="font-mono font-bold text-cyan-300">LAPTOPHAUI</span> (giảm 500.000đ) hoặc{' '}
            <span className="font-mono font-bold text-cyan-300">NAMTHANH2026</span> (giảm 1.000.000đ). Kiểm tra cấu hình chi tiết &amp; đặt hàng ngay.
          </p>

          <div className="pt-1 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onExploreFlashSale}
              className="px-4 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition"
            >
              Săn ưu đãi Flash Sale
            </button>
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
          </div>
        </div>

        <div className="bg-slate-900/90 border border-slate-700 rounded-xl p-4 text-xs space-y-2 min-w-[240px]">
          <div className="font-semibold text-emerald-400 text-sm">Cam kết NamThanh Store</div>
          <div className="text-slate-200">• 100% laptop chính hãng, ẩn mẫu ngừng bán</div>
          <div className="text-slate-200">• Tồn kho &amp; giá cấu hình cập nhật thực tế</div>
          <div className="text-slate-200">• Thanh toán COD hoặc VietQR động</div>
          <div className="text-slate-200">• Tra cứu bảo hành Serial/IMEI 24/7</div>
        </div>
      </section>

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
                <p className="text-xs text-slate-500 mt-1">{item.subtitle}</p>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
