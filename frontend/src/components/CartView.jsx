import React from 'react';
import { formatVND } from '../utils/format';

function CartRow({ item, onUpdateQty, onRemoveItem, onViewPromotion }) {
  const quantity = Number(item.quantity || 0);
  const maxStock = Number(item.maxStock || 0);
  const imageUrl = item.thumbnailUrl || item.thumbnail_url || 'https://placehold.co/240x180?text=NamThanh';
  const lineTotal = Number(item.price || 0) * quantity;

  return (
    <article className="grid grid-cols-[88px_minmax(0,1fr)] gap-4 border-b border-slate-200 py-5 last:border-b-0 sm:grid-cols-[112px_minmax(0,1fr)_130px_136px_150px_72px] sm:items-center sm:gap-5">
      <div className="row-span-2 flex h-24 w-[88px] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white sm:row-span-1 sm:h-24 sm:w-28">
        <img src={imageUrl} alt={item.productName} loading="lazy" className="h-full w-full object-contain p-2" />
      </div>

      <div className="min-w-0 self-start">
        <button type="button" onClick={() => onViewPromotion(item)} className="line-clamp-2 text-left text-sm font-semibold text-slate-900 hover:text-blue-700 sm:text-base">
          {item.productName}
        </button>
        <p className="mt-1 text-xs leading-5 text-slate-500">{item.specText || 'Cấu hình đang cập nhật'}</p>
        <button type="button" onClick={() => onViewPromotion(item)} className="mt-2 text-xs font-semibold text-blue-600 underline decoration-blue-200 underline-offset-2 hover:text-blue-800">
          Xem thông tin khuyến mãi
        </button>
      </div>

      <div className="col-start-2 text-sm tabular-nums sm:col-start-auto">
        <span className="mr-2 text-xs text-slate-500 sm:hidden">Đơn giá</span>
        <span className="font-medium text-slate-800">{formatVND(item.price)}</span>
      </div>

      <div className="col-start-2 flex items-center gap-2 sm:col-start-auto sm:justify-center">
        <span className="text-xs text-slate-500 sm:hidden">Số lượng</span>
        <div className="inline-flex items-center overflow-hidden rounded-lg border border-slate-300 bg-white">
          <button type="button" aria-label={`Giảm số lượng ${item.productName}`} disabled={quantity <= 1} onClick={() => onUpdateQty(item.variantId, quantity - 1)} className="h-9 w-9 text-lg font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40">−</button>
          <span aria-live="polite" className="min-w-10 text-center text-sm font-semibold tabular-nums">{quantity}</span>
          <button type="button" aria-label={`Tăng số lượng ${item.productName}`} disabled={maxStock > 0 && quantity >= maxStock} onClick={() => onUpdateQty(item.variantId, quantity + 1)} className="h-9 w-9 text-lg font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40">+</button>
        </div>
        {maxStock > 0 && <span className="hidden text-[11px] text-slate-500 lg:inline">Còn {maxStock}</span>}
      </div>

      <div className="col-start-2 text-sm font-bold text-red-600 tabular-nums sm:col-start-auto sm:text-right">
        <span className="mr-2 text-xs font-normal text-slate-500 sm:hidden">Thành tiền</span>
        {formatVND(lineTotal)}
      </div>

      <button type="button" onClick={() => onRemoveItem(item.variantId)} className="col-start-2 justify-self-start text-xs font-semibold text-red-600 hover:text-red-800 hover:underline sm:col-start-auto sm:justify-self-end">
        Xoá
      </button>
    </article>
  );
}

export default function CartView({
  cartItems = [],
  loading = false,
  error = '',
  onRetry,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onContinueShopping,
  onCheckout,
  onViewPromotion,
}) {
  const subtotal = cartItems.reduce((sum, item) => sum + Number(item.price || 0) * Number(item.quantity || 0), 0);

  return (
    <main className="min-h-full bg-slate-50 px-4 py-6 sm:py-10">
      <div className="mx-auto max-w-7xl space-y-5">
        <header className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-7">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-600">NamThanh Laptop Store</p>
            <h1 className="mt-1 text-xl font-bold text-slate-950 sm:text-2xl">THÔNG TIN GIỎ HÀNG</h1>
            <p className="mt-1 text-sm text-slate-500">Kiểm tra sản phẩm và số lượng trước khi đặt hàng.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onContinueShopping} className="rounded-lg border border-blue-600 px-4 py-2.5 text-xs font-bold text-blue-700 transition hover:bg-blue-50 sm:text-sm">
              CHỌN TIẾP SẢN PHẨM KHÁC
            </button>
            {cartItems.length > 0 && <button type="button" onClick={onClearCart} className="rounded-lg border border-red-200 px-4 py-2.5 text-xs font-bold text-red-700 transition hover:bg-red-50 sm:text-sm">XOÁ GIỎ HÀNG</button>}
          </div>
        </header>

        {error && cartItems.length > 0 && <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 sm:flex-row sm:items-center sm:justify-between"><span>{error}</span><button type="button" onClick={onRetry} disabled={loading} className="self-start rounded-lg border border-red-300 px-3 py-1.5 text-xs font-semibold hover:bg-red-100 disabled:opacity-50 sm:self-auto">Thử tải lại</button></div>}

        {loading ? (
          <section role="status" aria-live="polite" className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-600 shadow-sm">
            <span className="mx-auto mb-3 block h-8 w-8 animate-spin rounded-full border-4 border-slate-200 border-t-blue-600" />
            Đang tải thông tin giỏ hàng…
          </section>
        ) : error && cartItems.length === 0 ? (
          <section role="alert" className="rounded-2xl border border-red-200 bg-white px-6 py-12 text-center shadow-sm">
            <h2 className="text-lg font-bold text-slate-900">Chưa tải được giỏ hàng</h2>
            <p className="mt-2 text-sm text-red-700">{error}</p>
            <button type="button" onClick={onRetry} disabled={loading} className="mt-5 rounded-lg bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50">Thử tải lại</button>
          </section>
        ) : cartItems.length === 0 ? (
          <section className="rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-blue-50 text-3xl text-blue-600" aria-hidden="true">🛒</div>
            <h2 className="mt-4 text-lg font-bold text-slate-900">Giỏ hàng đang trống</h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-slate-500">Chọn một chiếc laptop phù hợp, sản phẩm sẽ xuất hiện tại đây.</p>
            <button type="button" onClick={onContinueShopping} className="mt-6 rounded-lg bg-blue-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-700">CHỌN TIẾP SẢN PHẨM KHÁC</button>
          </section>
        ) : (
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white px-4 shadow-sm sm:px-6">
              <div className="hidden grid-cols-[112px_minmax(0,1fr)_130px_136px_150px_72px] gap-5 border-b border-slate-200 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500 sm:grid">
                <span className="col-span-2">Sản phẩm</span><span>Đơn giá</span><span className="text-center">Số lượng</span><span className="text-right">Thành tiền</span><span />
              </div>
              {cartItems.map((item) => <CartRow key={item.variantId} item={item} onUpdateQty={onUpdateQty} onRemoveItem={onRemoveItem} onViewPromotion={onViewPromotion} />)}
            </section>

            <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-24">
              <h2 className="text-base font-bold text-slate-900">TÓM TẮT ĐƠN HÀNG</h2>
              <div className="mt-4 flex justify-between gap-4 border-b border-slate-200 pb-4 text-sm"><span className="text-slate-600">Tạm tính ({cartItems.reduce((count, item) => count + Number(item.quantity || 0), 0)} sản phẩm)</span><strong className="tabular-nums text-slate-900">{formatVND(subtotal)}</strong></div>
              <div className="flex justify-between gap-4 py-4 text-base"><span className="font-semibold text-slate-800">Tổng cộng</span><strong className="tabular-nums text-red-600">{formatVND(subtotal)}</strong></div>
              <p className="mb-4 text-xs leading-5 text-slate-500">Mã giảm giá và thông tin giao hàng sẽ được áp dụng ở bước thanh toán.</p>
              <button type="button" onClick={onCheckout} className="w-full rounded-lg bg-emerald-600 px-4 py-3 text-sm font-bold text-white transition hover:bg-emerald-700">TIẾN HÀNH THANH TOÁN</button>
              <button type="button" onClick={onContinueShopping} className="mt-3 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50">CHỌN TIẾP SẢN PHẨM KHÁC</button>
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
