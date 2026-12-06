import React from 'react';
import { formatVND } from '../utils/format';

export default function ProductCard({
  product,
  onSelectProduct,
  onQuickAdd,
  isFavorite = false,
  onToggleFavorite,
  isCompared = false,
  onToggleCompare,
}) {
  if (Number(product?.status) === 0) return null;

  const price = Number(product.effective_price || product.base_price || 0);
  const original = product.original_price ? Number(product.original_price) : 0;
  const discountPercent =
    product.discount_percent !== undefined
      ? Number(product.discount_percent)
      : original > price
      ? Math.round(((original - price) / original) * 100)
      : 0;
  const stock = Number(product.total_stock ?? 0);
  const isOutOfStock = stock <= 0;
  const isLowStock = stock > 0 && stock <= 5;

  return (
    <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col justify-between hover:shadow-md transition relative">
      <div>
        <div className="flex items-center justify-between gap-2 mb-2 min-h-[24px]">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium truncate">
              {product.usage_type || product.category_name || 'Laptop'}
            </span>
            {discountPercent > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-600 text-[11px] font-bold shrink-0 tabular-nums">
                -{discountPercent}%
              </span>
            )}
          </div>

          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(product);
              }}
              aria-label={isFavorite ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'}
              title={isFavorite ? 'Bỏ khỏi yêu thích' : 'Thêm vào yêu thích'}
              className={`w-7 h-7 rounded-full border flex items-center justify-center text-sm shrink-0 transition ${
                isFavorite
                  ? 'bg-red-50 border-red-300 text-red-600'
                  : 'bg-white border-slate-200 text-slate-400 hover:text-red-500 hover:border-red-200'
              }`}
            >
              {isFavorite ? '♥' : '♡'}
            </button>
          )}
        </div>

        <div
          onClick={() => onSelectProduct(product.id)}
          className="cursor-pointer aspect-[4/3] bg-slate-50 rounded-lg mb-3 flex items-center justify-center overflow-hidden p-2"
        >
          <img
            src={product.thumbnail_url || 'https://placehold.co/400x300?text=NamThanh+Laptop'}
            alt={product.name}
            loading="lazy"
            className="max-h-full max-w-full object-contain"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-blue-600 uppercase">{product.brand}</span>
          {isOutOfStock ? (
            <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-semibold">Hết hàng</span>
          ) : isLowStock ? (
            <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-700 text-[10px] font-semibold">
              Còn {stock} máy
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-semibold">
              Còn hàng
            </span>
          )}
        </div>

        <h3
          onClick={() => onSelectProduct(product.id)}
          className="cursor-pointer font-semibold text-slate-900 mt-1 line-clamp-2 hover:text-blue-600 min-h-[40px] text-sm sm:text-base"
        >
          {product.name}
        </h3>
        <p className="text-xs text-slate-500 mt-1.5 line-clamp-2 min-h-[32px]">
          {product.main_spec || 'Cấu hình chính hãng NamThanh'}
        </p>
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100">
        <div className="flex items-baseline gap-2 flex-wrap tabular-nums">
          <span className="text-red-600 font-bold text-base">{formatVND(price)}</span>
          {original > price && (
            <span className="text-xs text-slate-400 line-through">{formatVND(original)}</span>
          )}
        </div>
        <div className="mt-3 flex gap-1.5">
          <button
            type="button"
            onClick={() => onSelectProduct(product.id)}
            className="flex-1 py-2 px-2 rounded-lg border border-slate-300 text-xs font-medium hover:bg-slate-50 transition"
          >
            Chi tiết
          </button>
          {onToggleCompare && (
            <button
              type="button"
              onClick={() => onToggleCompare(product)}
              title="So sánh cấu hình & giá"
              className={`py-2 px-2.5 rounded-lg border text-xs font-medium transition ${
                isCompared
                  ? 'bg-blue-50 border-blue-400 text-blue-700 font-semibold'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {isCompared ? '✓ So sánh' : '⇄'}
            </button>
          )}
          <button
            type="button"
            disabled={isOutOfStock}
            onClick={() => onQuickAdd(product)}
            className="flex-1 py-2 px-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-medium transition"
          >
            {isOutOfStock ? 'Hết hàng' : '+ Giỏ hàng'}
          </button>
        </div>
      </div>
    </div>
  );
}
