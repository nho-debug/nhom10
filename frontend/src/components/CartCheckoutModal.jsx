import React, { useEffect, useState } from 'react';
import { formatVND } from '../utils/format';
import { orderApi } from '../services/shopApi';

const PHONE_REGEX = /^(0|\+84)[0-9]{9,10}$/;

export default function CartCheckoutModal({
  isOpen,
  onClose,
  cartItems,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  user,
}) {
  const [recipientName, setRecipientName] = useState(user?.fullName || '');
  const [recipientPhone, setRecipientPhone] = useState(user?.phone || '');
  const [recipientEmail, setRecipientEmail] = useState(user?.email || '');
  const [shippingAddress, setShippingAddress] = useState(user?.address || '');
  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('COD');

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState('');

  const [cartNotice, setCartNotice] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [orderResult, setOrderResult] = useState(null);
  const [qrData, setQrData] = useState(null);
  const [checkingPayment, setCheckingPayment] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setRecipientName((prev) => prev || user?.fullName || '');
    setRecipientPhone((prev) => prev || user?.phone || '');
    setRecipientEmail((prev) => prev || user?.email || '');
    setShippingAddress((prev) => prev || user?.address || '');
  }, [isOpen, user]);

  useEffect(() => {
    if (!appliedCoupon || cartItems.length === 0) {
      if (cartItems.length === 0 && appliedCoupon) {
        setAppliedCoupon(null);
      }
      return;
    }

    const subtotal = cartItems.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
    if (subtotal < Number(appliedCoupon.minOrderAmount || 0)) {
      setAppliedCoupon(null);
      setCouponError('Tạm tính hiện tại thấp hơn mức tối thiểu của mã giảm giá, mã đã được gỡ.');
      return;
    }

    let nextDiscount = 0;
    if (appliedCoupon.discountType === 'PERCENT') {
      nextDiscount = (subtotal * Number(appliedCoupon.discountValue)) / 100;
      if (appliedCoupon.maxDiscountAmount) {
        nextDiscount = Math.min(nextDiscount, Number(appliedCoupon.maxDiscountAmount));
      }
    } else {
      nextDiscount = Number(appliedCoupon.discountValue);
    }
    nextDiscount = Math.round(Math.min(Math.max(0, nextDiscount), subtotal));
    if (nextDiscount !== appliedCoupon.discountAmount) {
      setAppliedCoupon((prev) => (prev ? { ...prev, discountAmount: nextDiscount } : null));
    }
  }, [cartItems, appliedCoupon]);

  if (!isOpen) return null;

  const subtotal = cartItems.reduce((sum, item) => sum + Number(item.price) * Number(item.quantity), 0);
  const discountAmount = appliedCoupon ? Number(appliedCoupon.discountAmount || 0) : 0;
  const totalAmount = Math.max(0, subtotal - discountAmount);

  const handleQtyStep = (item, nextQty) => {
    setCartNotice('');
    const maxStock = Number(item.maxStock || 0);
    if (maxStock > 0 && nextQty > maxStock) {
      setCartNotice(`"${item.productName}" chỉ còn tối đa ${maxStock} máy trong kho.`);
      return;
    }
    onUpdateQty(item.variantId, nextQty);
  };

  const handleApplyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    setCouponError('');
    if (!code) {
      setCouponError('Vui lòng nhập mã giảm giá.');
      return;
    }
    if (cartItems.length === 0) {
      setCouponError('Giỏ hàng đang trống.');
      return;
    }

    setCouponLoading(true);
    try {
      const res = await orderApi.applyCoupon({
        code,
        items: cartItems.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
      });
      setAppliedCoupon(res.data.data);
      setCouponInput(res.data.data.code);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err.response?.data?.message || 'Không thể áp dụng mã giảm giá.');
    } finally {
      setCouponLoading(false);
    }
  };

  const handleCheckPaymentStatus = async () => {
    if (!orderResult?.orderCode) return;
    setCheckingPayment(true);
    try {
      const res = await orderApi.getPaymentStatus(orderResult.orderCode);
      const statusData = res?.data?.data;
      if (statusData) {
        setOrderResult((prev) => ({
          ...prev,
          paymentStatus: statusData.paymentStatus,
          orderStatus: statusData.orderStatus,
        }));
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Không thể kiểm tra trạng thái thanh toán.');
    } finally {
      setCheckingPayment(false);
    }
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (cartItems.length === 0) {
      setErrorMsg('Giỏ hàng đang trống.');
      return;
    }
    const cleanPhone = recipientPhone.trim().replace(/[\s.-]+/g, '');
    if (!recipientName.trim() || !cleanPhone || !shippingAddress.trim()) {
      setErrorMsg('Vui lòng nhập đầy đủ họ tên, số điện thoại và địa chỉ nhận hàng.');
      return;
    }
    if (!PHONE_REGEX.test(cleanPhone)) {
      setErrorMsg('Số điện thoại người nhận không đúng định dạng (VD: 0987654321).');
      return;
    }

    setSubmitting(true);
    try {
      const res = await orderApi.createOrder({
        recipientName: recipientName.trim(),
        recipientPhone: cleanPhone,
        recipientEmail: recipientEmail.trim() || null,
        shippingAddress: shippingAddress.trim(),
        note: note.trim() || null,
        paymentMethod,
        couponCode: appliedCoupon?.code || null,
        items: cartItems.map((i) => ({ variantId: i.variantId, quantity: i.quantity })),
      });
      const created = res.data.data;
      setOrderResult(created);
      setAppliedCoupon(null);
      setCouponInput('');
      onClearCart();

      if (created.paymentMethod === 'VIETQR') {
        const qrRes = await orderApi.createVietQR(created.orderCode);
        setQrData(qrRes.data.data);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Đặt hàng thất bại, vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <h2 className="text-lg font-bold text-slate-900">Giỏ hàng &amp; Đặt hàng NamThanh</h2>
          <button
            type="button"
            onClick={() => {
              setOrderResult(null);
              setQrData(null);
              setErrorMsg('');
              setCartNotice('');
              onClose();
            }}
            className="text-slate-500 hover:text-slate-900 text-sm font-semibold"
          >
            Đóng
          </button>
        </div>

        {orderResult ? (
          <div className="mt-4 space-y-4">
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 space-y-1">
              <div className="font-bold text-base">
                Đặt hàng thành công — Mã đơn: <span className="font-mono">{orderResult.orderCode}</span>
              </div>
              <div className="text-xs sm:text-sm tabular-nums space-y-0.5">
                <div>Tạm tính: {formatVND(orderResult.subtotalAmount)}</div>
                {Number(orderResult.discountAmount) > 0 && (
                  <div className="text-emerald-700">Giảm giá Voucher: -{formatVND(orderResult.discountAmount)}</div>
                )}
                <div>
                  Tổng thanh toán: <strong className="text-red-600">{formatVND(orderResult.totalAmount)}</strong> (
                  {orderResult.paymentMethod})
                </div>
                <div className="pt-1 flex items-center gap-2">
                  <span>Trạng thái thanh toán:</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                      orderResult.paymentStatus === 'PAID'
                        ? 'bg-emerald-200 text-emerald-900'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {orderResult.paymentStatus === 'PAID' ? 'Đã thanh toán (PAID)' : 'Chưa thanh toán (UNPAID)'}
                  </span>
                </div>
              </div>
            </div>

            {qrData && (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-center space-y-2.5">
                <div className="font-bold text-sm text-slate-900">Quét mã VietQR để chuyển khoản</div>
                <img
                  src={qrData.qrImageUrl}
                  alt="VietQR"
                  className="mx-auto w-56 h-56 object-contain bg-white p-2 rounded-xl border"
                />
                <div className="text-xs text-slate-700 space-y-1 tabular-nums">
                  <div>
                    Số tài khoản: <strong className="font-mono">{qrData.accountNo}</strong> ({qrData.accountName})
                  </div>
                  <div>
                    Số tiền chính xác: <strong className="text-red-600">{formatVND(qrData.amount)}</strong>
                  </div>
                  <div>
                    Nội dung chuyển khoản: <strong className="font-mono text-blue-700">{qrData.transferContent}</strong>
                  </div>
                </div>
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={checkingPayment}
                    onClick={handleCheckPaymentStatus}
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold"
                  >
                    {checkingPayment ? 'Đang kiểm tra...' : 'Kiểm tra trạng thái thanh toán'}
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            {cartNotice && (
              <div role="alert" className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                {cartNotice}
              </div>
            )}

            {cartItems.length === 0 ? (
              <div className="text-center py-8 text-slate-500 text-sm">
                Chưa có sản phẩm nào trong giỏ hàng.
              </div>
            ) : (
              <div className="space-y-2">
                {cartItems.map((item) => {
                  const maxStock = Number(item.maxStock || 0);
                  const lineTotal = Number(item.price) * Number(item.quantity);
                  return (
                    <div
                      key={item.variantId}
                      className="flex flex-wrap items-center justify-between gap-3 border border-slate-200 rounded-xl p-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-slate-900">{item.productName}</div>
                        <div className="text-xs text-slate-500">{item.specText}</div>
                        <div className="text-xs text-slate-600 mt-0.5 tabular-nums">
                          Đơn giá: <span className="text-red-600 font-semibold">{formatVND(item.price)}</span> • Thành
                          tiền: <strong className="text-slate-900">{formatVND(lineTotal)}</strong>
                          {maxStock > 0 && <span className="text-slate-400"> (Kho: {maxStock})</span>}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleQtyStep(item, item.quantity - 1)}
                          className="w-7 h-7 rounded border border-slate-300 hover:bg-slate-50 font-bold"
                        >
                          -
                        </button>
                        <input
                          type="number"
                          min={1}
                          max={maxStock > 0 ? maxStock : undefined}
                          value={item.quantity}
                          onChange={(e) => {
                            const val = Math.floor(Number(e.target.value));
                            if (Number.isFinite(val) && val >= 1) {
                              handleQtyStep(item, val);
                            }
                          }}
                          className="w-11 text-center border border-slate-200 rounded py-0.5 text-xs font-semibold tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => handleQtyStep(item, item.quantity + 1)}
                          className="w-7 h-7 rounded border border-slate-300 hover:bg-slate-50 font-bold"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.variantId)}
                          className="text-xs text-red-600 hover:underline ml-2 font-medium"
                        >
                          Xóa
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Ma giam gia */}
            <div className="border-t border-slate-200 pt-3 space-y-2">
              <label className="block text-xs font-semibold text-slate-700">Mã giảm giá / Voucher</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Nhập mã (VD: LAPTOPHAUI, NAMTHANH2026)"
                  value={couponInput}
                  onChange={(e) => {
                    setCouponInput(e.target.value.toUpperCase());
                    setCouponError('');
                  }}
                  className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-xs sm:text-sm uppercase font-mono"
                />
                <button
                  type="button"
                  disabled={couponLoading || cartItems.length === 0}
                  onClick={handleApplyCoupon}
                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold shrink-0"
                >
                  {couponLoading ? 'Đang kiểm tra...' : 'Áp dụng'}
                </button>
              </div>
              {couponError && (
                <p role="alert" className="text-xs text-red-600 font-medium">
                  {couponError}
                </p>
              )}
              {appliedCoupon && (
                <div className="flex items-center justify-between p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800">
                  <span>
                    Đã áp dụng mã <strong className="font-mono">{appliedCoupon.code}</strong> — Giảm{' '}
                    <strong className="tabular-nums">{formatVND(discountAmount)}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedCoupon(null);
                      setCouponInput('');
                      setCouponError('');
                    }}
                    className="text-red-600 font-semibold hover:underline"
                  >
                    Bỏ mã
                  </button>
                </div>
              )}
            </div>

            <form onSubmit={handleCheckout} noValidate className="space-y-3 border-t border-slate-200 pt-4">
              {errorMsg && (
                <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  {errorMsg}
                </div>
              )}
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Họ và tên người nhận *"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
                <input
                  type="tel"
                  placeholder="Số điện thoại *"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="Địa chỉ nhận hàng *"
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
                <input
                  type="email"
                  placeholder="Email nhận thông báo (tùy chọn)"
                  value={recipientEmail}
                  onChange={(e) => setRecipientEmail(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                >
                  <option value="COD">Thanh toán khi nhận hàng (COD)</option>
                  <option value="VIETQR">Chuyển khoản VietQR động</option>
                </select>
                <input
                  type="text"
                  placeholder="Ghi chú đơn hàng (tùy chọn)"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm"
                />
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-1.5 text-sm tabular-nums">
                <div className="flex items-center justify-between text-slate-600">
                  <span>Tạm tính:</span>
                  <span className="font-semibold text-slate-900">{formatVND(subtotal)}</span>
                </div>
                <div className="flex items-center justify-between text-emerald-700">
                  <span>Giảm giá Voucher:</span>
                  <span className="font-semibold">-{formatVND(discountAmount)}</span>
                </div>
                <div className="flex items-center justify-between pt-1.5 border-t border-slate-200">
                  <span className="font-bold text-slate-900">Tổng thanh toán:</span>
                  <span className="text-lg font-bold text-red-600">{formatVND(totalAmount)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || cartItems.length === 0}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-sm transition"
              >
                {submitting ? 'Đang xử lý đơn hàng...' : 'Xác nhận đặt hàng'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
