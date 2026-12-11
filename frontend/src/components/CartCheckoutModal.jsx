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
  const [province, setProvince] = useState('');
  const [district, setDistrict] = useState('');
  const [streetAddress, setStreetAddress] = useState(user?.address || '');
  const [note, setNote] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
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
  const [qrError, setQrError] = useState('');
  const [creatingQr, setCreatingQr] = useState(false);
  const [checkingPayment, setCheckingPayment] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setRecipientName((prev) => prev || user?.fullName || '');
    setRecipientPhone((prev) => prev || user?.phone || '');
    setRecipientEmail((prev) => prev || user?.email || '');
    setStreetAddress((prev) => prev || user?.address || '');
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

  const updateField = (field, setter) => (event) => {
    setter(event.target.value);
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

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
    setErrorMsg('');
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
      } else {
        setErrorMsg('Chưa nhận được trạng thái thanh toán. Vui lòng thử lại.');
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || (err.request ? 'Không thể kết nối để kiểm tra thanh toán. Vui lòng thử lại.' : 'Không thể kiểm tra trạng thái thanh toán.'));
    } finally {
      setCheckingPayment(false);
    }
  };

  const handleCreateVietQR = async (orderCode) => {
    if (!orderCode || creatingQr) return;
    setCreatingQr(true);
    setQrError('');
    try {
      const qrRes = await orderApi.createVietQR(orderCode);
      setQrData(qrRes.data.data);
    } catch (err) {
      setQrError(err.response?.data?.message || 'Đơn hàng đã được tạo nhưng chưa thể tạo mã VietQR. Vui lòng thử lại.');
    } finally {
      setCreatingQr(false);
    }
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setErrorMsg('');
    setFieldErrors({});

    if (cartItems.length === 0) {
      setErrorMsg('Giỏ hàng đang trống.');
      return;
    }
    const cleanPhone = recipientPhone.trim().replace(/[\s.-]+/g, '');
    const nextErrors = {};
    if (!recipientName.trim()) nextErrors.recipientName = 'Vui lòng nhập họ và tên.';
    if (!recipientEmail.trim()) nextErrors.recipientEmail = 'Vui lòng nhập email.';
    if (!cleanPhone) nextErrors.recipientPhone = 'Vui lòng nhập số điện thoại.';
    if (!province.trim()) nextErrors.province = 'Vui lòng chọn tỉnh/thành phố.';
    if (!district.trim()) nextErrors.district = 'Vui lòng nhập quận/huyện.';
    if (!streetAddress.trim()) nextErrors.streetAddress = 'Vui lòng nhập tòa nhà/tên đường.';
    if (recipientEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail.trim())) {
      nextErrors.recipientEmail = 'Email chưa đúng định dạng.';
    }
    if (Object.keys(nextErrors).length) {
      setFieldErrors(nextErrors);
      const fieldLabels = {
        recipientName: 'họ và tên',
        recipientEmail: 'email',
        recipientPhone: 'số điện thoại',
        province: 'tỉnh/thành phố',
        district: 'quận/huyện',
        streetAddress: 'tòa nhà/tên đường',
      };
      setErrorMsg(`Vui lòng kiểm tra ${Object.keys(nextErrors).map((field) => fieldLabels[field]).filter(Boolean).join(', ')}.`);
      return;
    }
    if (!PHONE_REGEX.test(cleanPhone)) {
      setFieldErrors({ recipientPhone: 'Số điện thoại chưa đúng định dạng (VD: 0987654321).' });
      setErrorMsg('Vui lòng kiểm tra số điện thoại.');
      return;
    }

    const fullAddress = [streetAddress.trim(), district.trim(), province.trim()].join(', ');
    if (fullAddress.length > 255) {
      setFieldErrors({ streetAddress: 'Địa chỉ giao hàng quá dài (tối đa 255 ký tự).' });
      setErrorMsg('Vui lòng rút gọn địa chỉ giao hàng.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await orderApi.createOrder({
        recipientName: recipientName.trim(),
        recipientPhone: cleanPhone,
        recipientEmail: recipientEmail.trim() || null,
        shippingAddress: fullAddress,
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
        await handleCreateVietQR(created.orderCode);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || (err.request ? 'Không thể kết nối để đặt hàng. Vui lòng kiểm tra mạng và thử lại.' : 'Không thể tạo đơn hàng. Vui lòng thử lại.'));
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
              setQrError('');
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
            {errorMsg && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                {errorMsg}
              </div>
            )}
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
                  Tổng tiền: <strong className="text-red-600">{formatVND(orderResult.totalAmount)}</strong> (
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
            {orderResult.paymentMethod === 'VIETQR' && !qrData && (
              <div role="alert" className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <p>{qrError || 'Đơn hàng đã được tạo. Chưa có mã VietQR để thanh toán.'}</p>
                <button
                  type="button"
                  disabled={creatingQr}
                  onClick={() => handleCreateVietQR(orderResult.orderCode)}
                  className="mt-2 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {creatingQr ? 'Đang tạo mã VietQR...' : 'Thử tạo lại mã VietQR'}
                </button>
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

            <form onSubmit={handleCheckout} noValidate className="space-y-4 border-t border-slate-200 pt-4">
              {errorMsg && (
                <div role="alert" className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  {errorMsg}
                </div>
              )}
              <section className="space-y-3 rounded-xl border border-slate-200 p-4">
                <h3 className="text-sm font-bold uppercase tracking-wide text-slate-900">ĐỊA CHỈ NHẬN HÀNG</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="space-y-1 text-xs font-medium text-slate-700">
                    Họ và tên <span className="text-red-600">*</span>
                    <input required autoComplete="name" value={recipientName} onChange={updateField('recipientName', setRecipientName)} aria-invalid={Boolean(fieldErrors.recipientName)} className={`w-full border rounded-lg px-3 py-2 text-sm ${fieldErrors.recipientName ? 'border-red-500' : 'border-slate-300'}`} />
                    {fieldErrors.recipientName && <span role="alert" className="block text-red-600">{fieldErrors.recipientName}</span>}
                  </label>
                  <label className="space-y-1 text-xs font-medium text-slate-700">
                    Email <span className="text-red-600">*</span>
                    <input required type="email" autoComplete="email" value={recipientEmail} onChange={updateField('recipientEmail', setRecipientEmail)} aria-invalid={Boolean(fieldErrors.recipientEmail)} className={`w-full border rounded-lg px-3 py-2 text-sm ${fieldErrors.recipientEmail ? 'border-red-500' : 'border-slate-300'}`} />
                    {fieldErrors.recipientEmail && <span role="alert" className="block text-red-600">{fieldErrors.recipientEmail}</span>}
                  </label>
                  <label className="space-y-1 text-xs font-medium text-slate-700">
                    Số điện thoại <span className="text-red-600">*</span>
                    <input required type="tel" autoComplete="tel" value={recipientPhone} onChange={updateField('recipientPhone', setRecipientPhone)} aria-invalid={Boolean(fieldErrors.recipientPhone)} className={`w-full border rounded-lg px-3 py-2 text-sm ${fieldErrors.recipientPhone ? 'border-red-500' : 'border-slate-300'}`} />
                    {fieldErrors.recipientPhone && <span role="alert" className="block text-red-600">{fieldErrors.recipientPhone}</span>}
                  </label>
                  <label className="space-y-1 text-xs font-medium text-slate-700">
                    Tỉnh/Thành phố <span className="text-red-600">*</span>
                    <input required autoComplete="address-level1" value={province} onChange={updateField('province', setProvince)} aria-invalid={Boolean(fieldErrors.province)} className={`w-full border rounded-lg px-3 py-2 text-sm ${fieldErrors.province ? 'border-red-500' : 'border-slate-300'}`} />
                    {fieldErrors.province && <span role="alert" className="block text-red-600">{fieldErrors.province}</span>}
                  </label>
                  <label className="space-y-1 text-xs font-medium text-slate-700">
                    Quận/Huyện <span className="text-red-600">*</span>
                    <input required autoComplete="address-level2" value={district} onChange={updateField('district', setDistrict)} aria-invalid={Boolean(fieldErrors.district)} className={`w-full border rounded-lg px-3 py-2 text-sm ${fieldErrors.district ? 'border-red-500' : 'border-slate-300'}`} />
                    {fieldErrors.district && <span role="alert" className="block text-red-600">{fieldErrors.district}</span>}
                  </label>
                  <label className="space-y-1 text-xs font-medium text-slate-700 sm:col-span-2">
                    Tòa nhà/Tên đường... <span className="text-red-600">*</span>
                    <input required autoComplete="street-address" value={streetAddress} onChange={updateField('streetAddress', setStreetAddress)} aria-invalid={Boolean(fieldErrors.streetAddress)} className={`w-full border rounded-lg px-3 py-2 text-sm ${fieldErrors.streetAddress ? 'border-red-500' : 'border-slate-300'}`} />
                    {fieldErrors.streetAddress && <span role="alert" className="block text-red-600">{fieldErrors.streetAddress}</span>}
                  </label>
                  <label className="space-y-1 text-xs font-medium text-slate-700 sm:col-span-2">
                    Nhập ghi chú
                    <textarea rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" />
                  </label>
                </div>
              </section>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-stretch">
                <label className="flex flex-col justify-center gap-2 rounded-xl border border-slate-200 p-3 text-xs font-semibold text-slate-700">
                  Phương thức thanh toán
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full border border-slate-300 rounded-lg px-3 py-2 text-sm bg-white"
                  >
                    <option value="COD">Thanh toán khi nhận hàng (COD)</option>
                    <option value="VIETQR">Thanh toán chuyển khoản (VietQR)</option>
                  </select>
                </label>

                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2 text-sm tabular-nums">
                  <div className="flex items-center justify-between text-slate-600">
                    <span>Tạm tính:</span>
                    <span className="font-semibold text-slate-900">{formatVND(subtotal)}</span>
                  </div>
                  <div className="flex items-center justify-between text-emerald-700">
                    <span>Giảm giá Voucher:</span>
                    <span className="font-semibold">-{formatVND(discountAmount)}</span>
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-slate-200">
                    <span className="font-bold text-slate-900">Tổng tiền:</span>
                    <span className="text-lg font-bold text-red-600">{formatVND(totalAmount)}</span>
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting || cartItems.length === 0}
                className="w-full py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold text-sm transition"
              >
                {submitting
                  ? 'Đang xử lý đơn hàng...'
                  : paymentMethod === 'VIETQR'
                    ? 'Đặt hàng & thanh toán chuyển khoản'
                    : 'Đặt hàng COD'}
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
