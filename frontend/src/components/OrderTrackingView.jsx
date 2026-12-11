import React, { useCallback, useEffect, useState } from 'react';
import { orderApi } from '../services/shopApi';
import { formatDateTimeVN, formatVND } from '../utils/format';

const ORDER_STATUS_META = {
  PENDING: { label: 'Chờ xác nhận', className: 'bg-amber-100 text-amber-800 border-amber-200' },
  CONFIRMED: { label: 'Đã xác nhận', className: 'bg-blue-100 text-blue-800 border-blue-200' },
  PACKING: { label: 'Đang đóng gói', className: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
  SHIPPING: { label: 'Đang giao hàng', className: 'bg-cyan-100 text-cyan-800 border-cyan-200' },
  COMPLETED: { label: 'Hoàn tất', className: 'bg-emerald-100 text-emerald-700 border-emerald-200' },
  CANCELLED: { label: 'Đã hủy', className: 'bg-red-100 text-red-700 border-red-200' },
};

const PAYMENT_STATUS_META = {
  UNPAID: { label: 'Chưa thanh toán', className: 'bg-amber-100 text-amber-800' },
  PAID: { label: 'Đã thanh toán', className: 'bg-emerald-100 text-emerald-700' },
};

const PROGRESS_STEPS = ['PENDING', 'CONFIRMED', 'PACKING', 'SHIPPING', 'COMPLETED'];

export default function OrderTrackingView({ user, onOpenAuth }) {
  const [orders, setOrders] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [searchCode, setSearchCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [selectedOrder, setSelectedOrder] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailNotice, setDetailNotice] = useState('');
  const [orderAction, setOrderAction] = useState('');
  const [qrData, setQrData] = useState(null);

  const fetchMyOrders = useCallback(
    async (nextStatus = statusFilter) => {
      if (!user) return;
      setLoading(true);
      setErrorMsg('');
      try {
        const params = {};
        if (nextStatus) params.status = nextStatus;
        const res = await orderApi.getMyOrders(params);
        setOrders(res?.data?.data || []);
      } catch (err) {
        setErrorMsg(err.response?.data?.message || 'Không thể tải danh sách đơn hàng.');
      } finally {
        setLoading(false);
      }
    },
    [user, statusFilter]
  );

  useEffect(() => {
    if (user) {
      fetchMyOrders(statusFilter);
    } else {
      setOrders([]);
      setSelectedOrder(null);
    }
  }, [user, statusFilter, fetchMyOrders]);

  const handleOpenDetail = async (identifier) => {
    setDetailLoading(true);
    setDetailError('');
    setDetailNotice('');
    setQrData(null);
    try {
      const res = await orderApi.getOrderDetail(identifier);
      setSelectedOrder(res?.data?.data || null);
    } catch (err) {
      setSelectedOrder(null);
      setDetailError(err.response?.data?.message || 'Không thể tải chi tiết đơn hàng.');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCustomerOrderAction = async (action) => {
    if (!selectedOrder || orderAction) return;
    setOrderAction(action);
    setDetailError('');
    setDetailNotice('');
    setQrData(null);
    try {
      const response = action === 'CANCEL'
        ? await orderApi.cancelMyOrder(selectedOrder.id)
        : await orderApi.confirmReceived(selectedOrder.id);
      const updatedOrder = response?.data?.data;
      if (!updatedOrder) throw new Error('Máy chủ chưa trả về trạng thái đơn hàng mới.');
      setSelectedOrder((current) => ({
        ...current,
        orderStatus: updatedOrder.orderStatus,
        paymentStatus: updatedOrder.paymentStatus,
        cancelReason: action === 'CANCEL' ? 'Khách hàng yêu cầu hủy đơn hàng' : current.cancelReason,
      }));
      setDetailNotice(response?.data?.message || (action === 'CANCEL' ? 'Đã hủy đơn hàng.' : 'Đã xác nhận nhận hàng.'));
      await fetchMyOrders();
    } catch (err) {
      setDetailError(err.response?.data?.message || (err.request
        ? 'Không thể kết nối để cập nhật đơn hàng. Vui lòng thử lại.'
        : err.message || 'Không thể cập nhật đơn hàng. Vui lòng thử lại.'));
    } finally {
      setOrderAction('');
    }
  };

  const handleLookupByCode = async (e) => {
    e.preventDefault();
    const code = searchCode.trim().toUpperCase();
    setDetailError('');
    if (!code) {
      setDetailError('Vui lòng nhập mã đơn hàng để tra cứu (VD: NT12345678).');
      return;
    }
    await handleOpenDetail(code);
  };

  const handleLoadQr = async (orderCode) => {
    setDetailError('');
    try {
      const res = await orderApi.createVietQR(orderCode);
      setQrData(res?.data?.data || null);
    } catch (err) {
      setDetailError(err.response?.data?.message || 'Không thể tạo mã VietQR cho đơn hàng này.');
    }
  };

  if (!user) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-4">
          <h1 className="text-xl font-bold text-slate-900">Theo dõi đơn hàng NamThanh</h1>
          <p className="text-sm text-slate-600">
            Vui lòng đăng nhập tài khoản để xem danh sách, trạng thái giao hàng và chi tiết đơn hàng của bạn.
          </p>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold"
          >
            Đăng nhập ngay
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-8 space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Theo dõi đơn hàng của bạn</h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Kiểm tra mã đơn, ngày đặt, sản phẩm, trạng thái thanh toán và tiến độ giao hàng.
            </p>
          </div>

          <form onSubmit={handleLookupByCode} noValidate className="flex gap-2 w-full sm:w-auto">
            <input
              type="text"
              value={searchCode}
              onChange={(e) => {
                setSearchCode(e.target.value);
                setDetailError('');
              }}
              placeholder="Nhập mã đơn (VD: NT...)"
              className="border border-slate-300 rounded-lg px-3 py-2 text-xs sm:text-sm uppercase font-mono flex-1 sm:w-52"
            />
            <button
              type="submit"
              disabled={detailLoading}
              className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shrink-0"
            >
              {detailLoading ? 'Đang tìm...' : 'Tra mã đơn'}
            </button>
          </form>
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { value: '', label: 'Tất cả' },
            { value: 'PENDING', label: 'Chờ xác nhận' },
            { value: 'CONFIRMED', label: 'Đã xác nhận' },
            { value: 'PACKING', label: 'Đang đóng gói' },
            { value: 'SHIPPING', label: 'Đang giao' },
            { value: 'COMPLETED', label: 'Hoàn tất' },
            { value: 'CANCELLED', label: 'Đã hủy' },
          ].map((tab) => (
            <button
              key={tab.label}
              type="button"
              onClick={() => setStatusFilter(tab.value)}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition ${
                statusFilter === tab.value
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-400'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {detailError && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
            {detailError}
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
            {errorMsg}
          </div>
        )}

        {loading && <div className="py-8 text-center text-sm text-slate-500">Đang tải đơn hàng...</div>}

        {!loading && !errorMsg && orders.length === 0 && (
          <div className="py-8 text-center text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
            Bạn chưa có đơn hàng nào phù hợp với bộ lọc hiện tại.
          </div>
        )}

        {!loading && orders.length > 0 && (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-slate-100 text-left text-slate-700">
                  <th className="p-3 border-b font-semibold">Mã đơn</th>
                  <th className="p-3 border-b font-semibold">Ngày đặt</th>
                  <th className="p-3 border-b font-semibold">Sản phẩm</th>
                  <th className="p-3 border-b font-semibold">Tổng tiền</th>
                  <th className="p-3 border-b font-semibold">Thanh toán</th>
                  <th className="p-3 border-b font-semibold">Giao hàng</th>
                  <th className="p-3 border-b font-semibold">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {orders.map((o) => {
                  const oStatus = ORDER_STATUS_META[o.order_status] || {
                    label: o.order_status,
                    className: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  const pStatus = PAYMENT_STATUS_META[o.payment_status] || {
                    label: o.payment_status,
                    className: 'bg-slate-100 text-slate-700',
                  };
                  return (
                    <tr key={o.id} className="hover:bg-slate-50">
                      <td className="p-3 font-mono font-bold text-slate-900">{o.order_code}</td>
                      <td className="p-3 tabular-nums text-slate-600">{formatDateTimeVN(o.created_at)}</td>
                      <td className="p-3 max-w-xs">
                        <div className="line-clamp-2 text-slate-800 font-medium">
                          {o.items_summary || `${o.item_count || 1} sản phẩm`}
                        </div>
                      </td>
                      <td className="p-3 font-bold text-red-600 tabular-nums">{formatVND(o.total_amount)}</td>
                      <td className="p-3">
                        <div className="text-[11px] font-semibold text-slate-600">{o.payment_method}</div>
                        <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[11px] font-semibold ${pStatus.className}`}>
                          {pStatus.label}
                        </span>
                      </td>
                      <td className="p-3">
                        <span className={`inline-block px-2.5 py-1 rounded-full border text-xs font-semibold ${oStatus.className}`}>
                          {oStatus.label}
                        </span>
                      </td>
                      <td className="p-3">
                        <button
                          type="button"
                          onClick={() => handleOpenDetail(o.order_code)}
                          className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-semibold"
                        >
                          Xem chi tiết
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedOrder && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 space-y-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Chi tiết đơn hàng <span className="font-mono text-blue-700">{selectedOrder.orderCode}</span>
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full border text-xs font-semibold ${
                    (ORDER_STATUS_META[selectedOrder.orderStatus] || {}).className || 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {(ORDER_STATUS_META[selectedOrder.orderStatus] || {}).label || selectedOrder.orderStatus}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1 tabular-nums">
                Ngày đặt: {formatDateTimeVN(selectedOrder.createdAt)}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setSelectedOrder(null);
                setQrData(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              Đóng chi tiết
            </button>
          </div>

          {selectedOrder.orderStatus !== 'CANCELLED' ? (
            <div className="grid grid-cols-5 gap-2 text-center text-[11px] sm:text-xs">
              {PROGRESS_STEPS.map((stepKey, idx) => {
                const currentIdx = PROGRESS_STEPS.indexOf(selectedOrder.orderStatus);
                const reached = idx <= currentIdx;
                return (
                  <div
                    key={stepKey}
                    className={`p-2 rounded-lg border font-semibold ${
                      reached
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-700'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {ORDER_STATUS_META[stepKey]?.label}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
              Đơn hàng đã bị hủy{selectedOrder.cancelReason ? ` — Lý do: ${selectedOrder.cancelReason}` : '.'}
            </div>
          )}

          {detailNotice && (
            <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-700">
              {detailNotice}
            </div>
          )}
          {detailError && (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-700">
              {detailError}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {['PENDING', 'CONFIRMED', 'PACKING'].includes(selectedOrder.orderStatus) && selectedOrder.paymentStatus !== 'PAID' && (
              <button
                type="button"
                disabled={Boolean(orderAction)}
                onClick={() => handleCustomerOrderAction('CANCEL')}
                className="rounded-lg bg-red-600 px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {orderAction === 'CANCEL' ? 'Đang hủy đơn...' : 'Hủy đơn hàng'}
              </button>
            )}
            {selectedOrder.orderStatus === 'SHIPPING' && (
              <button
                type="button"
                disabled={Boolean(orderAction)}
                onClick={() => handleCustomerOrderAction('RECEIVED')}
                className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {orderAction === 'RECEIVED' ? 'Đang xác nhận...' : 'Đã nhận hàng'}
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-4 text-xs sm:text-sm">
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
              <div className="font-bold text-slate-800 mb-1">Thông tin người nhận</div>
              <div>Họ tên: <strong>{selectedOrder.recipientName}</strong></div>
              <div>Số điện thoại: <strong className="tabular-nums">{selectedOrder.recipientPhone}</strong></div>
              <div>Địa chỉ: {selectedOrder.shippingAddress}</div>
              {selectedOrder.note && <div>Ghi chú: {selectedOrder.note}</div>}
            </div>

            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1 tabular-nums">
              <div className="font-bold text-slate-800 mb-1">Thanh toán &amp; Tổng tiền</div>
              <div>
                Phương thức: <strong>{selectedOrder.paymentMethod}</strong> —{' '}
                <span className="font-semibold">
                  {(PAYMENT_STATUS_META[selectedOrder.paymentStatus] || {}).label || selectedOrder.paymentStatus}
                </span>
              </div>
              <div>Tạm tính: {formatVND(selectedOrder.subtotalAmount)}</div>
              {Number(selectedOrder.discountAmount) > 0 && (
                <div className="text-emerald-700">Giảm giá: -{formatVND(selectedOrder.discountAmount)}</div>
              )}
              <div className="text-base font-bold text-red-600 pt-1">
                Tổng thanh toán: {formatVND(selectedOrder.totalAmount)}
              </div>
              {selectedOrder.paymentMethod === 'VIETQR' &&
                selectedOrder.paymentStatus === 'UNPAID' &&
                selectedOrder.orderStatus !== 'CANCELLED' && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => handleLoadQr(selectedOrder.orderCode)}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                    >
                      Hiện mã VietQR thanh toán
                    </button>
                  </div>
                )}
            </div>
          </div>

          {qrData && (
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-center space-y-2">
              <div className="text-sm font-bold text-slate-900">Quét mã VietQR để thanh toán đơn {qrData.orderCode}</div>
              <img src={qrData.qrImageUrl} alt="VietQR" className="mx-auto w-48 h-48 object-contain bg-white p-2 rounded-lg border" />
              <div className="text-xs text-slate-700 tabular-nums">
                Số tiền: <strong className="text-red-600">{formatVND(qrData.amount)}</strong> • Nội dung:{' '}
                <strong className="font-mono text-blue-700">{qrData.transferContent}</strong>
              </div>
            </div>
          )}

          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-slate-100 text-left text-slate-700">
                  <th className="p-2.5 border-b font-semibold">Sản phẩm</th>
                  <th className="p-2.5 border-b font-semibold">Cấu hình</th>
                  <th className="p-2.5 border-b font-semibold">Đơn giá</th>
                  <th className="p-2.5 border-b font-semibold">SL</th>
                  <th className="p-2.5 border-b font-semibold">Serial / IMEI</th>
                  <th className="p-2.5 border-b font-semibold">Thành tiền</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 tabular-nums">
                {(selectedOrder.items || []).map((item) => (
                  <tr key={item.id}>
                    <td className="p-2.5 font-medium text-slate-900">{item.product_name_snapshot}</td>
                    <td className="p-2.5 text-slate-600">{item.variant_spec_snapshot}</td>
                    <td className="p-2.5">{formatVND(item.unit_price)}</td>
                    <td className="p-2.5">{item.quantity}</td>
                    <td className="p-2.5">
                      {item.serialNumbers?.length ? <ul className="space-y-1">{item.serialNumbers.map((serial) => <li key={serial} className="font-mono text-xs text-slate-800">{serial}</li>)}</ul> : <span className="text-xs text-slate-400">Chưa gán</span>}
                    </td>
                    <td className="p-2.5 font-semibold text-red-600">{formatVND(item.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
