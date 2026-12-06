import React, { useEffect, useState } from 'react';
import { catalogApi } from '../services/shopApi';
import { formatVND } from '../utils/format';

export default function CompareModal({
  isOpen,
  onClose,
  compareList,
  onRemoveCompare,
  onClearCompare,
  onOpenDetail,
  onQuickAdd,
}) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [diffOnly, setDiffOnly] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (compareList.length < 2) {
      setItems(compareList);
      setErrorMsg('Vui lòng chọn từ 2 đến 3 mẫu laptop để so sánh.');
      return;
    }

    let cancelled = false;
    setLoading(true);
    setErrorMsg('');
    catalogApi
      .compareProducts(compareList.map((p) => p.id))
      .then((res) => {
        if (!cancelled) {
          setItems(res?.data?.data || compareList);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setItems(compareList);
          setErrorMsg(err.response?.data?.message || '');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, compareList]);

  if (!isOpen) return null;

  const activeItems = items.length > 0 ? items : compareList;
  const lowestPrice =
    activeItems.length > 0
      ? Math.min(...activeItems.map((p) => Number(p.effective_price || p.base_price || 0)))
      : 0;

  const specRows = [
    {
      key: 'brand',
      label: 'Thương hiệu',
      getValue: (p) => p.brand || '—',
    },
    {
      key: 'usage',
      label: 'Nhu cầu',
      getValue: (p) => p.usage_type || p.category_name || '—',
    },
    {
      key: 'cpu',
      label: 'CPU',
      getValue: (p) => p.defaultVariant?.cpu || p.variants?.[0]?.cpu || 'Đang cập nhật',
    },
    {
      key: 'ram',
      label: 'RAM',
      getValue: (p) => p.defaultVariant?.ram || p.variants?.[0]?.ram || 'Đang cập nhật',
    },
    {
      key: 'ssd',
      label: 'Ổ cứng SSD',
      getValue: (p) => p.defaultVariant?.ssd || p.variants?.[0]?.ssd || 'Đang cập nhật',
    },
    {
      key: 'vga',
      label: 'Card đồ họa (VGA)',
      getValue: (p) => p.defaultVariant?.gpu || p.variants?.[0]?.gpu || 'Onboard',
    },
    {
      key: 'screen',
      label: 'Màn hình',
      getValue: (p) => p.defaultVariant?.screen || p.variants?.[0]?.screen || 'Tiêu chuẩn FHD',
    },
    {
      key: 'warranty',
      label: 'Bảo hành',
      getValue: (p) => `${p.warranty_months || 24} tháng`,
    },
    {
      key: 'stock',
      label: 'Trạng thái & Kho',
      getValue: (p) =>
        Number(p.status) === 0
          ? 'Ngừng kinh doanh'
          : Number(p.total_stock || 0) > 0
          ? `Còn ${p.total_stock} máy`
          : 'Hết hàng',
    },
  ];

  const visibleRows = diffOnly
    ? specRows.filter((row) => new Set(activeItems.map((p) => row.getValue(p))).size > 1)
    : specRows;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-5xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              So sánh Laptop song song ({activeItems.length}/3)
            </h2>
            <p className="text-xs text-slate-500">Đặt cạnh cấu hình phần cứng, tồn kho và mức giá</p>
          </div>
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={diffOnly}
                onChange={(e) => setDiffOnly(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              <span>Chỉ hiện điểm khác biệt</span>
            </label>
            <button
              type="button"
              onClick={onClearCompare}
              className="text-xs font-medium text-red-600 hover:underline"
            >
              Xóa tất cả
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              Đóng
            </button>
          </div>
        </div>

        {loading && (
          <div className="py-8 text-center text-sm text-slate-500">Đang tải thông số so sánh chi tiết...</div>
        )}

        {errorMsg && (
          <div className="mt-3 p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
            {errorMsg}
          </div>
        )}

        {!loading && activeItems.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-xs sm:text-sm min-w-[640px]">
              <thead>
                <tr>
                  <th className="p-3 border border-slate-200 bg-slate-50 text-left w-40 align-top font-bold text-slate-700">
                    Tiêu chí
                  </th>
                  {activeItems.map((p) => {
                    const price = Number(p.effective_price || p.base_price || 0);
                    const original = Number(p.original_price || 0);
                    const isBestPrice = activeItems.length >= 2 && price === lowestPrice;
                    return (
                      <th key={p.id} className="p-3 border border-slate-200 bg-white align-top text-left">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold text-blue-600 uppercase">{p.brand}</span>
                            <button
                              type="button"
                              onClick={() => onRemoveCompare(p.id)}
                              className="text-[11px] text-slate-400 hover:text-red-600"
                            >
                              Bỏ
                            </button>
                          </div>
                          <div className="aspect-[4/3] max-h-32 bg-slate-50 rounded-lg flex items-center justify-center p-2">
                            <img
                              src={p.thumbnail_url || 'https://placehold.co/300x220?text=NamThanh'}
                              alt={p.name}
                              className="max-h-full max-w-full object-contain"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenDetail(p.id);
                            }}
                            className="font-bold text-slate-900 hover:text-blue-600 line-clamp-2 text-left"
                          >
                            {p.name}
                          </button>
                          <div className="tabular-nums space-y-0.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-base font-bold text-red-600">{formatVND(price)}</span>
                              {isBestPrice && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                                  Giá tốt nhất
                                </span>
                              )}
                            </div>
                            {original > price && (
                              <div className="text-xs text-slate-400 line-through">{formatVND(original)}</div>
                            )}
                          </div>
                        </div>
                      </th>
                    );
                  })}
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => (
                  <tr key={row.key}>
                    <td className="p-3 border border-slate-200 bg-slate-50 font-semibold text-slate-700">
                      {row.label}
                    </td>
                    {activeItems.map((p) => (
                      <td key={`${row.key}-${p.id}`} className="p-3 border border-slate-200 text-slate-800">
                        {row.getValue(p)}
                      </td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <td className="p-3 border border-slate-200 bg-slate-50 font-semibold text-slate-700">
                    Thao tác
                  </td>
                  {activeItems.map((p) => {
                    const blocked = Number(p.status) === 0 || Number(p.total_stock || 0) <= 0;
                    return (
                      <td key={`act-${p.id}`} className="p-3 border border-slate-200">
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenDetail(p.id);
                            }}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50"
                          >
                            Chi tiết
                          </button>
                          <button
                            type="button"
                            disabled={blocked}
                            onClick={() => onQuickAdd(p, p.defaultVariant || p.variants?.[0])}
                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-medium"
                          >
                            {blocked ? 'Không khả dụng' : '+ Giỏ hàng'}
                          </button>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
