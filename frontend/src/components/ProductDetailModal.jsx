import React, { useEffect, useMemo, useState } from 'react';
import { formatVND } from '../utils/format';

export default function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
  onBuyNow,
  isFavorite,
  onToggleFavorite,
  isCompared,
  onToggleCompare,
}) {
  const variants = useMemo(() => product?.variants || [], [product]);
  const images = useMemo(() => {
    if (!product) return [];
    const list = (product.images || []).map((img) => img.image_url).filter(Boolean);
    if (product.thumbnail_url && !list.includes(product.thumbnail_url)) {
      list.unshift(product.thumbnail_url);
    }
    if (list.length === 0) {
      list.push('https://placehold.co/600x450?text=NamThanh+Laptop');
    }
    return list;
  }, [product]);

  const [activeImage, setActiveImage] = useState(images[0]);
  const [selectedVariantId, setSelectedVariantId] = useState(() => {
    const firstAvailable = variants.find((v) => Number(v.status) !== 0 && Number(v.stock_quantity) > 0);
    return firstAvailable?.id || variants[0]?.id || null;
  });
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setActiveImage(images[0]);
  }, [images]);

  useEffect(() => {
    const firstAvailable = variants.find((v) => Number(v.status) !== 0 && Number(v.stock_quantity) > 0);
    setSelectedVariantId(firstAvailable?.id || variants[0]?.id || null);
    setQuantity(1);
  }, [product?.id, variants]);

  if (!product) return null;
  if (Number(product.status) === 0) return null;

  const selectedVariant = variants.find((v) => v.id === selectedVariantId) || variants[0] || null;
  const activePrice = Number(selectedVariant?.price ?? product.effective_price ?? product.base_price ?? 0);
  const originalPrice = Number(selectedVariant?.original_price ?? product.original_price ?? 0);
  const discountPercent =
    selectedVariant?.discount_percent !== undefined
      ? Number(selectedVariant.discount_percent || 0)
      : originalPrice > activePrice
      ? Math.round(((originalPrice - activePrice) / originalPrice) * 100)
      : 0;

  const isProductDiscontinued = Number(product.status) === 0;
  const isVariantDiscontinued = selectedVariant ? Number(selectedVariant.status) === 0 : false;
  const variantStock = selectedVariant ? Number(selectedVariant.stock_quantity || 0) : Number(product.total_stock || 0);
  const isOutOfStock = variantStock <= 0;
  const isPurchaseBlocked = isProductDiscontinued || isVariantDiscontinued || isOutOfStock;

  const handleSelectVariant = (variant) => {
    setSelectedVariantId(variant.id);
    const nextMax = Math.max(1, Number(variant.stock_quantity || 0));
    setQuantity((prev) => Math.min(Math.max(1, prev), nextMax));
  };

  const handleQtyChange = (nextVal) => {
    const parsed = Number(nextVal);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setQuantity(1);
      return;
    }
    const maxAllowed = Math.max(1, variantStock);
    setQuantity(Math.min(Math.floor(parsed), maxAllowed));
  };

  let blockReason = '';
  if (isProductDiscontinued) {
    blockReason = 'Sản phẩm này đã ngừng kinh doanh, không thể đặt mua.';
  } else if (isVariantDiscontinued) {
    blockReason = 'Phiên bản cấu hình này đã ngừng kinh doanh, vui lòng chọn phiên bản khác.';
  } else if (isOutOfStock) {
    blockReason = 'Phiên bản cấu hình này hiện đã hết hàng trong kho.';
  }

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-blue-600 uppercase">{product.brand}</span>
              {product.category_name && (
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-medium">
                  {product.category_name}
                </span>
              )}
              {product.usage_type && (
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-medium">
                  {product.usage_type}
                </span>
              )}
              <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[11px] font-semibold">
                + Bảo hành {product.warranty_months || 24} tháng
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                  isProductDiscontinued
                    ? 'bg-red-100 text-red-700'
                    : 'bg-emerald-100 text-emerald-700'
                }`}
              >
                {isProductDiscontinued ? 'Ngừng kinh doanh' : 'Đang kinh doanh'}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 mt-1">{product.name}</h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(product)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                isFavorite
                  ? 'bg-red-50 border-red-300 text-red-600'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {isFavorite ? '♥ Đã thích' : '♡ Yêu thích'}
            </button>
            <button
              type="button"
              onClick={() => onToggleCompare(product)}
              className={`px-3 py-1.5 rounded-lg border text-xs font-semibold transition ${
                isCompared
                  ? 'bg-blue-50 border-blue-400 text-blue-700'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
              }`}
            >
              {isCompared ? '✓ Đang so sánh' : '⇄ So sánh'}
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

        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 mt-5">
          {/* Album anh */}
          <div className="md:col-span-5 space-y-3">
            <div className="aspect-[4/3] rounded-xl border border-slate-200 bg-slate-50 flex items-center justify-center p-4 overflow-hidden">
              <img
                src={activeImage}
                alt={product.name}
                className="max-h-full max-w-full object-contain"
              />
            </div>
            {images.length > 1 && (
              <div className="flex items-center gap-2 overflow-x-auto pb-1">
                {images.map((imgUrl, idx) => (
                  <button
                    key={`${imgUrl}-${idx}`}
                    type="button"
                    onClick={() => setActiveImage(imgUrl)}
                    className={`w-16 h-14 rounded-lg border p-1 bg-white shrink-0 overflow-hidden transition ${
                      activeImage === imgUrl
                        ? 'border-blue-600 ring-2 ring-blue-100'
                        : 'border-slate-200 hover:border-slate-400'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${product.name} ${idx + 1}`}
                      loading="lazy"
                      className="w-full h-full object-contain"
                    />
                  </button>
                ))}
              </div>
            )}

            {product.description && (
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600 leading-relaxed">
                <div className="font-semibold text-slate-800 mb-1">Mô tả sản phẩm</div>
                {product.description}
              </div>
            )}
          </div>

          {/* Bien the & Thong so chi tiet */}
          <div className="md:col-span-7 space-y-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2">
              <div className="flex flex-wrap items-baseline gap-3 tabular-nums">
                <span className="text-2xl font-bold text-red-600">{formatVND(activePrice)}</span>
                {originalPrice > activePrice && (
                  <>
                    <span className="text-sm text-slate-400 line-through">{formatVND(originalPrice)}</span>
                    <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-600 text-xs font-bold">
                      -{discountPercent}%
                    </span>
                  </>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-3 text-xs tabular-nums">
                <span className="text-slate-600">
                  Tồn kho phiên bản đang chọn:{' '}
                  <strong className={variantStock > 0 ? 'text-emerald-700' : 'text-red-600'}>
                    {variantStock} máy
                  </strong>
                </span>
                {selectedVariant?.sku && (
                  <span className="text-slate-500 font-mono">SKU: {selectedVariant.sku}</span>
                )}
              </div>
            </div>

            {variants.length > 0 && (
              <div className="space-y-2">
                <div className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                  Chọn phiên bản cấu hình ({variants.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {variants.map((v) => {
                    const isSelected = selectedVariant?.id === v.id;
                    const vDisabled = Number(v.status) === 0 || Number(v.stock_quantity || 0) <= 0;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => handleSelectVariant(v)}
                        className={`text-left rounded-xl border p-3 transition ${
                          isSelected
                            ? 'border-blue-600 bg-blue-50/70 ring-2 ring-blue-100'
                            : 'border-slate-200 bg-white hover:border-blue-400'
                        } ${vDisabled ? 'opacity-75' : ''}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-900">
                            {v.ram} • {v.ssd}
                          </span>
                          <span className="text-xs font-bold text-red-600 tabular-nums">
                            {formatVND(v.price)}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 mt-1 truncate">
                          {v.cpu} {v.color ? `• ${v.color}` : ''}
                        </div>
                        <div className="text-[11px] mt-1 tabular-nums">
                          {Number(v.status) === 0 ? (
                            <span className="text-red-600 font-semibold">Ngừng kinh doanh</span>
                          ) : Number(v.stock_quantity) > 0 ? (
                            <span className="text-emerald-700 font-medium">Còn {v.stock_quantity} máy</span>
                          ) : (
                            <span className="text-red-600 font-semibold">Hết hàng</span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Bang thong so ky thuat chi tiet */}
            <div className="border border-slate-200 rounded-xl overflow-hidden">
              <div className="bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800 uppercase">
                Thông số kỹ thuật chi tiết
              </div>
              <table className="w-full text-xs sm:text-sm">
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="px-3 py-2 text-slate-500 w-36 bg-slate-50 font-medium">CPU</td>
                    <td className="px-3 py-2 text-slate-900 font-medium">{selectedVariant?.cpu || 'Đang cập nhật'}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-slate-500 bg-slate-50 font-medium">RAM</td>
                    <td className="px-3 py-2 text-slate-900 font-medium">{selectedVariant?.ram || 'Đang cập nhật'}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-slate-500 bg-slate-50 font-medium">Ổ cứng SSD</td>
                    <td className="px-3 py-2 text-slate-900 font-medium">{selectedVariant?.ssd || 'Đang cập nhật'}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-slate-500 bg-slate-50 font-medium">Card đồ họa (VGA)</td>
                    <td className="px-3 py-2 text-slate-900 font-medium">{selectedVariant?.gpu || 'Onboard'}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-slate-500 bg-slate-50 font-medium">Màn hình</td>
                    <td className="px-3 py-2 text-slate-900 font-medium">{selectedVariant?.screen || 'Tiêu chuẩn FHD'}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-slate-500 bg-slate-50 font-medium">Màu sắc</td>
                    <td className="px-3 py-2 text-slate-900 font-medium">{selectedVariant?.color || 'Tiêu chuẩn'}</td>
                  </tr>
                  <tr>
                    <td className="px-3 py-2 text-slate-500 bg-slate-50 font-medium">Bảo hành</td>
                    <td className="px-3 py-2 text-emerald-700 font-semibold">
                      Chính hãng {product.warranty_months || 24} tháng tại NamThanh
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            {blockReason && (
              <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                {blockReason}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden">
                <button
                  type="button"
                  disabled={isPurchaseBlocked || quantity <= 1}
                  onClick={() => handleQtyChange(quantity - 1)}
                  className="px-3 py-2 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-sm font-bold"
                >
                  -
                </button>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, variantStock)}
                  disabled={isPurchaseBlocked}
                  value={quantity}
                  onChange={(e) => handleQtyChange(e.target.value)}
                  className="w-12 text-center py-2 text-sm font-semibold tabular-nums focus:outline-none disabled:bg-slate-50"
                />
                <button
                  type="button"
                  disabled={isPurchaseBlocked || quantity >= variantStock}
                  onClick={() => handleQtyChange(quantity + 1)}
                  className="px-3 py-2 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 text-sm font-bold"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={isPurchaseBlocked}
                onClick={() => {
                  onAddToCart(product, selectedVariant, quantity);
                }}
                className="flex-1 min-w-[140px] py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition"
              >
                {isPurchaseBlocked ? 'Không thể đặt mua' : 'Thêm vào giỏ hàng'}
              </button>

              <button
                type="button"
                disabled={isPurchaseBlocked}
                onClick={() => {
                  onBuyNow(product, selectedVariant, quantity);
                }}
                className="flex-1 min-w-[130px] py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-semibold transition"
              >
                Mua ngay
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
