import React, { useCallback, useEffect, useState } from 'react';
import { catalogApi, orderApi, statsApi, warrantyApi } from '../services/shopApi';
import { formatVND } from '../utils/format';

const EMPTY_PRODUCT = { categoryId: '', name: '', brand: '', usageType: 'Van phong', basePrice: '', originalPrice: '', thumbnailUrl: '', description: '', variant: { cpu: '', ram: '', ssd: '', gpu: '', screen: '', color: '', importPrice: '', price: '', stockQuantity: '0' } };
const EMPTY_CATEGORY = { name: '', brand: '', description: '' };
const EMPTY_VARIANT = { sku: '', cpu: '', ram: '', ssd: '', gpu: '', screen: '', color: '', importPrice: '', price: '', stockQuantity: '0' };
const localDateTime = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
const dateOnly = (date) => localDateTime(date).slice(0, 10);
const dateTimeInput = (value) => String(value || '').replace(' ', 'T').slice(0, 16);
const createEmptyCoupon = () => { const now = new Date(); const end = new Date(now); end.setDate(end.getDate() + 30); return { code: '', description: '', discountType: 'FIXED', discountValue: '', minOrderAmount: '0', maxDiscountAmount: '', quantity: '1', startDate: localDateTime(now), endDate: localDateTime(end) }; };
const createEmptyWarranty = () => { const start = new Date(); const end = new Date(start); end.setFullYear(end.getFullYear() + 2); return { serialNumber: '', productId: '', variantId: '', orderId: '', customerPhone: '', startDate: dateOnly(start), endDate: dateOnly(end), status: 'ACTIVE', note: '' }; };
const MAX_IMAGE_SIZE = 15 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const ORDER_TRANSITIONS = { PENDING: ['CONFIRMED', 'CANCELLED'], CONFIRMED: ['PACKING', 'CANCELLED'], PACKING: ['SHIPPING', 'CANCELLED'], SHIPPING: ['COMPLETED'], COMPLETED: [], CANCELLED: [] };
const ADMIN_NAV_ITEMS = [
  { id: 'stats', label: 'Thống kê', description: 'Doanh thu, đơn hàng và tồn kho' },
  { id: 'categories', label: 'Danh mục / hãng', description: 'Quản lý danh mục và thương hiệu' },
  { id: 'products', label: 'Sản phẩm', description: 'Laptop, trạng thái và biến thể' },
  { id: 'orders', label: 'Đơn hàng', description: 'Trạng thái và thanh toán đơn' },
  { id: 'coupons', label: 'Khuyến mãi', description: 'Mã giảm giá và lượt dùng' },
  { id: 'warranties', label: 'Bảo hành', description: 'Serial/IMEI và thời hạn' },
];

export default function AdminDashboardView({ user }) {
  const [summary, setSummary] = useState(null);
  const [reportPeriod, setReportPeriod] = useState('month');
  const [reportDate, setReportDate] = useState(() => dateOnly(new Date()));
  const [reportLoading, setReportLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState(false);
  const [reportError, setReportError] = useState('');
  const [reportSuccess, setReportSuccess] = useState('');
  const [orders, setOrders] = useState([]);
  const [adminLoading, setAdminLoading] = useState(true);
  const [adminDataError, setAdminDataError] = useState('');
  const [activeAdminPage, setActiveAdminPage] = useState('stats');
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [warranties, setWarranties] = useState([]);
  const [couponForm, setCouponForm] = useState(createEmptyCoupon);
  const [warrantyForm, setWarrantyForm] = useState(createEmptyWarranty);
  const [editingCoupon, setEditingCoupon] = useState(null);
  const [editingWarranty, setEditingWarranty] = useState(null);
  const [warrantyQuery, setWarrantyQuery] = useState('');
  const [warrantySearchInput, setWarrantySearchInput] = useState('');
  const [orderDetail, setOrderDetail] = useState(null);
  const [orderWarranties, setOrderWarranties] = useState([]);
  const [serialDrafts, setSerialDrafts] = useState({});
  const [serialEditDrafts, setSerialEditDrafts] = useState({});
  const [serialSavingItemId, setSerialSavingItemId] = useState(null);
  const [serialGenerateBusy, setSerialGenerateBusy] = useState(false);
  const [serialUpdateBusyId, setSerialUpdateBusyId] = useState(null);
  const [orderDetailLoadingId, setOrderDetailLoadingId] = useState(null);
  const [orderSerialsLoading, setOrderSerialsLoading] = useState(false);
  const [productForm, setProductForm] = useState(EMPTY_PRODUCT);
  const [categoryForm, setCategoryForm] = useState(EMPTY_CATEGORY);
  const [variantForm, setVariantForm] = useState(EMPTY_VARIANT);
  const [editingProduct, setEditingProduct] = useState(null);
  const [editingCategory, setEditingCategory] = useState(null);
  const [editingVariant, setEditingVariant] = useState(null);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [imageFile, setImageFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [orderActionId, setOrderActionId] = useState(null);
  const [productStatusChangingId, setProductStatusChangingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [notice, setNotice] = useState('');

  const loadAdminData = useCallback(async () => {
    setErrorMsg('');
    setAdminDataError('');
    setAdminLoading(true);
    try {
      const [oRes, pRes, cRes, couponRes, warrantyRes] = await Promise.all([
        orderApi.getOrders(), catalogApi.getAdminProducts(), catalogApi.getAdminCategories(), orderApi.getAdminCoupons(), warrantyApi.listAdmin(warrantyQuery),
      ]);
      setOrders(oRes.data.data || []);
      setProducts(pRes.data.data || []);
      setCategories(cRes.data.data || []);
      setCoupons(couponRes.data.data || []);
      setWarranties(warrantyRes.data.data || []);
    } catch (err) {
      const message = err.response?.data?.message || (err.request
        ? 'Không thể kết nối để tải dữ liệu quản trị. Vui lòng kiểm tra mạng.'
        : 'Không thể tải dữ liệu quản trị.');
      setAdminDataError(message);
    } finally {
      setAdminLoading(false);
    }
  }, [warrantyQuery]);

  const loadReport = useCallback(async () => {
    setReportLoading(true); setReportError(''); setSummary(null);
    try {
      const response = await statsApi.getSummary({ period: reportPeriod, date: reportDate });
      const payload = response?.data?.data;
      if (!payload || typeof payload !== 'object') throw new Error('Máy chủ trả về dữ liệu thống kê không hợp lệ.');
      const totalRevenue = Number(payload.totalRevenue ?? payload.total_revenue ?? 0);
      const totalOrders = Number(payload.totalOrders ?? payload.total_orders ?? 0);
      const completedOrders = Number(payload.completedOrders ?? payload.completed_orders ?? 0);
      const topProducts = (payload.topProducts ?? payload.top_products ?? []).map((product) => ({
        ...product,
        product_id: product.product_id ?? product.productId,
        product_name: product.product_name ?? product.productName,
        sold_quantity: Number(product.sold_quantity ?? product.soldQuantity ?? 0),
      }));
      setSummary({
        ...payload,
        totalRevenue: Number.isFinite(totalRevenue) ? totalRevenue : 0,
        totalOrders: Number.isFinite(totalOrders) ? totalOrders : 0,
        completedOrders: Number.isFinite(completedOrders) ? completedOrders : 0,
        topProducts,
        lowStock: payload.lowStock ?? payload.low_stock ?? [],
        // A non-empty top-product result is itself proof that the period has sales.
        hasData: totalOrders > 0 || topProducts.some((product) => product.sold_quantity > 0),
      });
    } catch (err) {
      setSummary(null);
      setReportError(err.response?.data?.message || err.message || 'Không thể tải báo cáo thống kê.');
    } finally { setReportLoading(false); }
  }, [reportPeriod, reportDate]);

  useEffect(() => { if (user?.role === 'ADMIN') loadAdminData(); }, [user, loadAdminData]);
  useEffect(() => { if (user?.role === 'ADMIN') loadReport(); }, [user, loadReport]);

  if (!user || user.role !== 'ADMIN') {
    return <div className="max-w-3xl mx-auto px-4 py-10 text-center"><div className="bg-white border rounded-2xl p-6 text-red-600 font-semibold">403 — Chỉ tài khoản Quản trị viên (ADMIN) mới được truy cập trang này.</div></div>;
  }

  const setProductField = (key, value) => setProductForm((prev) => ({ ...prev, [key]: value }));
  const setVariantField = (key, value, inProduct = false) => {
    if (inProduct) setProductForm((prev) => ({ ...prev, variant: { ...prev.variant, [key]: value } }));
    else setVariantForm((prev) => ({ ...prev, [key]: value }));
  };
  const messageFrom = (err) => err.response?.data?.message || (err.request
    ? 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra mạng và thử lại.'
    : 'Thao tác thất bại. Vui lòng thử lại.');

  const handleStatusChange = async (orderId, status) => {
    const cancelReason = status === 'CANCELLED' ? window.prompt('Nhập lý do hủy đơn (không bắt buộc):', '') : null;
    if (status === 'CANCELLED' && cancelReason === null) return;
    if (orderActionId) return;
    setOrderActionId(orderId); setErrorMsg(''); setNotice('');
    try {
      const response = await orderApi.updateOrderStatus(orderId, { status, cancelReason });
      setNotice(response?.data?.message || 'Đã cập nhật trạng thái đơn hàng.');
      await Promise.all([loadAdminData(), loadReport()]);
    } catch (err) { setErrorMsg(messageFrom(err)); }
    finally { setOrderActionId(null); }
  };

  const handleConfirmOrderPayment = async (order) => {
    if (orderActionId || order.payment_status === 'PAID') return;
    const transactionRef = window.prompt(`Nhập mã giao dịch/biên nhận thanh toán cho đơn ${order.order_code}:`, '');
    if (transactionRef === null) return;
    if (!transactionRef.trim()) {
      setErrorMsg('Vui lòng nhập mã giao dịch hoặc mã biên nhận để xác nhận thanh toán.');
      return;
    }

    setOrderActionId(order.id);
    setErrorMsg('');
    setNotice('');
    try {
      const response = await orderApi.confirmPayment({
        orderCode: order.order_code,
        transactionRef: transactionRef.trim(),
        amount: Number(order.total_amount),
        paymentMethod: order.payment_method,
      });
      setOrders((current) => current.map((item) => (
        item.id === order.id ? { ...item, payment_status: 'PAID' } : item
      )));
      setNotice(response?.data?.message || `Đã xác nhận thanh toán đơn ${order.order_code}.`);
      await loadAdminData();
    } catch (err) {
      setErrorMsg(messageFrom(err));
    } finally {
      setOrderActionId(null);
    }
  };

  const handleProductStatusChange = async (product) => {
    if (productStatusChangingId) return;
    const nextStatus = Number(product.status) === 1 ? 0 : 1;
    setProductStatusChangingId(product.id);
    setErrorMsg('');
    setNotice('');
    try {
      const response = await catalogApi.updateProductStatus(product.id, nextStatus);
      setProducts((current) => current.map((item) => (
        item.id === product.id ? { ...item, status: nextStatus } : item
      )));
      setNotice(response?.data?.message || (nextStatus ? 'Đã hiện sản phẩm trên cửa hàng.' : 'Đã ẩn sản phẩm khỏi cửa hàng.'));
      await loadAdminData();
    } catch (err) {
      setErrorMsg(messageFrom(err));
    } finally {
      setProductStatusChangingId(null);
    }
  };

  const handleCouponSubmit = async (event) => {
    event.preventDefault(); setBusy(true); setErrorMsg(''); setNotice('');
    try {
      const payload = { ...couponForm, code: couponForm.code.trim().toUpperCase(), discountValue: Number(couponForm.discountValue), minOrderAmount: Number(couponForm.minOrderAmount), maxDiscountAmount: couponForm.maxDiscountAmount === '' ? null : Number(couponForm.maxDiscountAmount), quantity: Number(couponForm.quantity) };
      if (!payload.code || payload.discountValue <= 0 || (payload.discountType === 'PERCENT' && payload.discountValue > 100) || payload.minOrderAmount < 0 || !Number.isInteger(payload.quantity) || payload.quantity < 1 || (payload.maxDiscountAmount !== null && payload.maxDiscountAmount <= 0) || new Date(payload.endDate) < new Date(payload.startDate)) {
        setErrorMsg('Kiểm tra mã, mức giảm, giá trị tối thiểu, lượt dùng và khoảng thời gian khuyến mãi.'); return;
      }
      if (editingCoupon) await orderApi.updateCoupon(editingCoupon, payload);
      else await orderApi.createCoupon(payload);
      setCouponForm(createEmptyCoupon()); setEditingCoupon(null); setNotice('Đã lưu mã giảm giá.'); await loadAdminData();
    } catch (err) { setErrorMsg(messageFrom(err)); }
    finally { setBusy(false); }
  };

  const editCoupon = (coupon) => {
    setEditingCoupon(coupon.id);
    setCouponForm({ code: coupon.code, description: coupon.description || '', discountType: coupon.discount_type, discountValue: String(coupon.discount_value), minOrderAmount: String(coupon.min_order_amount), maxDiscountAmount: coupon.max_discount_amount == null ? '' : String(coupon.max_discount_amount), quantity: String(coupon.quantity), startDate: dateTimeInput(coupon.start_date), endDate: dateTimeInput(coupon.end_date) });
  };

  const handleWarrantySubmit = async (event) => {
    event.preventDefault(); setBusy(true); setErrorMsg(''); setNotice('');
    try {
      if (!warrantyForm.startDate || !warrantyForm.endDate || warrantyForm.endDate < warrantyForm.startDate) { setErrorMsg('Ngày hết hạn phải hợp lệ và không được sớm hơn ngày bắt đầu.'); return; }
      if (editingWarranty) {
        await warrantyApi.update(editingWarranty, { startDate: warrantyForm.startDate, endDate: warrantyForm.endDate, status: warrantyForm.status, note: warrantyForm.note });
      } else {
        await warrantyApi.create({ ...warrantyForm, productId: Number(warrantyForm.productId), variantId: warrantyForm.variantId ? Number(warrantyForm.variantId) : null });
      }
      setWarrantyForm(createEmptyWarranty()); setEditingWarranty(null); setNotice(editingWarranty ? 'Đã cập nhật bảo hành.' : 'Đã tiếp nhận bảo hành.'); await loadAdminData();
    } catch (err) { setErrorMsg(messageFrom(err)); }
    finally { setBusy(false); }
  };

  const openOrderDetail = async (orderId) => {
    setOrderDetailLoadingId(orderId); setOrderSerialsLoading(true); setOrderDetail(null); setOrderWarranties([]); setErrorMsg(''); setNotice('');
    try {
      const response = await orderApi.getAdminOrderDetail(orderId);
      const detail = response.data.data;
      const warrantyResponse = await warrantyApi.listAdmin(detail.orderCode);
      setOrderDetail(detail);
      setSerialDrafts({});
      setOrderWarranties(warrantyResponse.data.data || []);
      setSerialEditDrafts(Object.fromEntries((warrantyResponse.data.data || []).map((warranty) => [warranty.id, warranty.serial_number])));
    } catch (err) { setErrorMsg(messageFrom(err)); }
    finally { setOrderDetailLoadingId(null); setOrderSerialsLoading(false); }
  };

  const handleAssignOrderSerial = async (item) => {
    if (!orderDetail || serialSavingItemId) return;
    const serialNumber = String(serialDrafts[item.id] || '').trim().toUpperCase();
    if (!/^[A-Z0-9_-]{4,50}$/.test(serialNumber)) {
      setErrorMsg('Serial/IMEI phải gồm 4–50 ký tự chữ, số, dấu gạch ngang hoặc gạch dưới.');
      return;
    }
    const itemWarranties = orderWarranties.filter((warranty) => Number(warranty.product_id) === Number(item.product_id)
      && (warranty.variant_id == null ? item.variant_id == null : Number(warranty.variant_id) === Number(item.variant_id)));
    if (itemWarranties.some((warranty) => String(warranty.serial_number).toUpperCase() === serialNumber)) {
      setErrorMsg('Mã Serial/IMEI này đã được gắn với dòng sản phẩm trong đơn.');
      return;
    }
    if (itemWarranties.length >= Number(item.quantity)) {
      setErrorMsg('Đã gắn đủ mã Serial/IMEI cho số lượng máy trong dòng đơn này.');
      return;
    }

    setSerialSavingItemId(item.id); setErrorMsg(''); setNotice('');
    try {
      const warranty = createEmptyWarranty();
      const response = await warrantyApi.create({
        ...warranty,
        serialNumber,
        productId: Number(item.product_id),
        variantId: item.variant_id == null ? null : Number(item.variant_id),
        orderId: orderDetail.orderCode,
        customerPhone: orderDetail.recipientPhone || '',
        note: 'Serial/IMEI được gán từ chi tiết đơn hàng.',
      });
      const savedWarranty = {
        id: response?.data?.data?.id,
        serial_number: response?.data?.data?.serialNumber || serialNumber,
        order_id: orderDetail.id,
        order_code: orderDetail.orderCode,
        product_id: Number(item.product_id),
        variant_id: item.variant_id == null ? null : Number(item.variant_id),
        product_name: item.product_name_snapshot,
      };
      setOrderWarranties((current) => [...current, savedWarranty]);
      setSerialEditDrafts((current) => ({ ...current, [savedWarranty.id]: savedWarranty.serial_number }));
      if (!warrantyQuery || warrantyQuery.toUpperCase() === orderDetail.orderCode.toUpperCase()) {
        setWarranties((current) => [savedWarranty, ...current]);
      }
      setSerialDrafts((current) => ({ ...current, [item.id]: '' }));
      setNotice(response?.data?.message || `Đã gắn Serial/IMEI ${serialNumber} cho đơn ${orderDetail.orderCode}.`);
      try {
        const refreshed = await warrantyApi.listAdmin(orderDetail.orderCode);
        const rows = refreshed.data.data || [];
        setOrderWarranties(rows);
        setSerialEditDrafts(Object.fromEntries(rows.map((warranty) => [warranty.id, warranty.serial_number])));
      } catch {
        setNotice(`Đã lưu Serial/IMEI ${serialNumber}; danh sách chưa tải lại được, hãy làm mới chi tiết đơn.`);
      }
    } catch (err) { setErrorMsg(messageFrom(err)); }
    finally { setSerialSavingItemId(null); }
  };

  const handleGenerateOrderSerials = async () => {
    if (!orderDetail || serialGenerateBusy) return;
    setSerialGenerateBusy(true); setErrorMsg(''); setNotice('');
    try {
      const response = await warrantyApi.generateOrderSerials(orderDetail.orderCode);
      const [orderWarrantyResponse, detailResponse, allWarrantyResponse] = await Promise.all([
        warrantyApi.listAdmin(orderDetail.orderCode),
        orderApi.getAdminOrderDetail(orderDetail.id),
        warrantyApi.listAdmin(warrantyQuery),
      ]);
      const orderRows = orderWarrantyResponse.data.data || [];
      setOrderWarranties(orderRows);
      setSerialEditDrafts(Object.fromEntries(orderRows.map((warranty) => [warranty.id, warranty.serial_number])));
      setWarranties(allWarrantyResponse.data.data || []);
      setOrderDetail(detailResponse.data.data);
      setNotice(response?.data?.message || 'Đã tự sinh Serial/IMEI cho các máy còn thiếu.');
    } catch (err) { setErrorMsg(messageFrom(err)); }
    finally { setSerialGenerateBusy(false); }
  };

  const handleUpdateOrderSerial = async (warranty) => {
    if (serialUpdateBusyId !== null) return;
    const serialNumber = String(serialEditDrafts[warranty.id] ?? warranty.serial_number).trim().toUpperCase();
    if (!/^[A-Z0-9_-]{4,50}$/.test(serialNumber)) {
      setErrorMsg('Serial/IMEI phải gồm 4–50 ký tự chữ, số, dấu gạch ngang hoặc gạch dưới.');
      return;
    }
    setSerialUpdateBusyId(warranty.id); setErrorMsg(''); setNotice('');
    try {
      const response = await warrantyApi.update(warranty.id, { serialNumber });
      const refreshed = await warrantyApi.listAdmin(orderDetail.orderCode);
      const rows = refreshed.data.data || [];
      setOrderWarranties(rows);
      setSerialEditDrafts(Object.fromEntries(rows.map((row) => [row.id, row.serial_number])));
      setWarranties((current) => current.map((row) => row.id === warranty.id ? { ...row, serial_number: serialNumber } : row));
      setNotice(response?.data?.message || `Đã cập nhật Serial/IMEI thành ${serialNumber}.`);
    } catch (err) { setErrorMsg(messageFrom(err)); }
    finally { setSerialUpdateBusyId(null); }
  };

  const downloadReport = async () => {
    setReportError(''); setReportSuccess(''); setExportLoading(true);
    try {
      const response = await statsApi.exportExcel({ period: reportPeriod, date: reportDate });
      const blobUrl = URL.createObjectURL(new Blob([response.data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      const disposition = response.headers?.['content-disposition'] || '';
      const serverFilename = disposition.match(/filename="?([^";]+)"?/i)?.[1];
      const link = document.createElement('a'); link.href = blobUrl; link.download = serverFilename || `namthanh-bao-cao-${reportPeriod}-${reportDate}.xlsx`;
      document.body.appendChild(link); link.click(); link.remove(); window.setTimeout(() => URL.revokeObjectURL(blobUrl), 30000);
      setReportSuccess('Đã xuất báo cáo Excel (.xlsx) thành công.');
    } catch (err) {
      let message = err.response?.data?.message;
      if (!message && err.response?.data instanceof Blob) {
        try { message = JSON.parse(await err.response.data.text()).message; } catch { /* Keep the fallback for non-JSON server errors. */ }
      }
      setReportError(message || 'Không thể xuất báo cáo Excel. Vui lòng thử lại.');
    } finally { setExportLoading(false); }
  };

  const onImageChange = (file) => {
    setImageFile(null);
    if (!file) return;
    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) { setErrorMsg('Ảnh phải có định dạng JPG, PNG hoặc WEBP.'); return; }
    if (file.size > MAX_IMAGE_SIZE) { setErrorMsg('Ảnh vượt quá giới hạn 15 MB. Vui lòng chọn ảnh nhỏ hơn.'); return; }
    setErrorMsg('');
    setImageFile(file);
  };

  const handleProductSubmit = async (event) => {
    event.preventDefault(); setBusy(true); setErrorMsg(''); setNotice('');
    try {
      let thumbnailUrl = productForm.thumbnailUrl;
      if (imageFile) {
        const uploaded = await catalogApi.uploadProductImage(imageFile);
        thumbnailUrl = uploaded.data.data.url;
      }
      const payload = { ...productForm, thumbnailUrl, categoryId: Number(productForm.categoryId), basePrice: Number(productForm.basePrice), originalPrice: productForm.originalPrice ? Number(productForm.originalPrice) : null,
        variant: Object.fromEntries(Object.entries(productForm.variant).map(([key, value]) => [key, ['price', 'importPrice', 'stockQuantity'].includes(key) ? Number(value) : value])) };
      if (!payload.categoryId || !payload.name.trim() || !payload.brand.trim() || payload.basePrice <= 0 || payload.variant.price <= 0 || payload.variant.importPrice < 0 || !Number.isInteger(payload.variant.stockQuantity) || payload.variant.stockQuantity < 0) {
        setErrorMsg('Kiểm tra tên, danh mục, giá bán phải lớn hơn 0, giá nhập không âm và tồn kho là số nguyên không âm.'); return;
      }
      if (editingProduct) await catalogApi.updateProduct(editingProduct, payload);
      else await catalogApi.createProduct(payload);
      setProductForm(EMPTY_PRODUCT); setImageFile(null); setEditingProduct(null); setNotice('Đã lưu sản phẩm.'); await loadAdminData(); await loadReport();
    } catch (err) { setErrorMsg(messageFrom(err)); }
    finally { setBusy(false); }
  };

  const startEditProduct = (product) => {
    setEditingProduct(product.id); setSelectedProduct(product.id); setImageFile(null);
    setProductForm({ ...EMPTY_PRODUCT, categoryId: String(product.category_id), name: product.name, brand: product.brand, usageType: product.usage_type || '', basePrice: String(product.base_price), originalPrice: product.original_price || '', thumbnailUrl: product.thumbnail_url || '', description: product.description || '' });
  };

  const handleCategorySubmit = async (event) => {
    event.preventDefault(); setBusy(true); setErrorMsg(''); setNotice('');
    try {
      if (!categoryForm.name.trim()) { setErrorMsg('Vui lòng nhập tên danh mục/hãng.'); return; }
      if (editingCategory) await catalogApi.updateCategory(editingCategory, categoryForm);
      else await catalogApi.createCategory(categoryForm);
      setCategoryForm(EMPTY_CATEGORY); setEditingCategory(null); setNotice('Đã lưu danh mục/hãng.'); await loadAdminData();
    } catch (err) { setErrorMsg(messageFrom(err)); }
    finally { setBusy(false); }
  };

  const submitVariant = async (event) => {
    event.preventDefault(); if (!selectedProduct) return;
    setBusy(true); setErrorMsg('');
    try {
      const payload = { ...variantForm, importPrice: Number(variantForm.importPrice), price: Number(variantForm.price), stockQuantity: Number(variantForm.stockQuantity) };
      if (payload.price <= 0 || payload.importPrice < 0 || !Number.isInteger(payload.stockQuantity) || payload.stockQuantity < 0) { setErrorMsg('Giá bán phải lớn hơn 0, giá nhập không âm và tồn kho là số nguyên không âm.'); return; }
      if (editingVariant) await catalogApi.updateVariant(selectedProduct, editingVariant, payload);
      else await catalogApi.addVariant(selectedProduct, payload);
      setVariantForm(EMPTY_VARIANT); setEditingVariant(null); setNotice('Đã lưu biến thể.'); await loadAdminData(); await loadReport();
    } catch (err) { setErrorMsg(messageFrom(err)); }
    finally { setBusy(false); }
  };

  const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
  const field = (label, value, onChange, type = 'text', required = false, extra = {}) => (
    <label className="block text-xs font-medium text-slate-700">{label}<input className={`${inputClass} mt-1`} type={type} value={value ?? ''} onChange={(e) => onChange(e.target.value)} required={required} {...extra} /></label>
  );
  const variantFields = (inProduct = false, values = inProduct ? productForm.variant : variantForm) => (
    <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {['sku', 'cpu', 'ram', 'ssd', 'gpu', 'screen', 'color', 'importPrice', 'price', 'stockQuantity'].map((key) => {
        const label = { sku: 'SKU', cpu: 'CPU', ram: 'RAM', ssd: 'SSD', gpu: 'GPU', screen: 'Màn hình', color: 'Màu', importPrice: 'Giá nhập (₫)', price: 'Giá bán (₫)', stockQuantity: 'Tồn kho' }[key];
        return field(label, values[key], (value) => setVariantField(key, value, inProduct), ['price', 'importPrice', 'stockQuantity'].includes(key) ? 'number' : 'text', key !== 'sku' && key !== 'gpu' && key !== 'screen', ['price', 'importPrice', 'stockQuantity'].includes(key) ? { min: key === 'price' ? 1 : 0, step: 1 } : {});
      })}
    </div>
  );

  const currentAdminPage = ADMIN_NAV_ITEMS.find((item) => item.id === activeAdminPage) || ADMIN_NAV_ITEMS[0];

  return (
    <div className="max-w-7xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold">Hệ thống quản trị — NamThanh Laptop</h1>
          <p className="text-sm font-semibold text-slate-700">{currentAdminPage.label}</p>
          <p className="text-xs text-slate-500">{currentAdminPage.description}</p>
        </div>
        {activeAdminPage === 'stats' && (
          <button type="button" onClick={downloadReport} disabled={reportLoading || exportLoading} className="px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium disabled:opacity-50">
            {exportLoading ? 'Đang xuất Excel…' : 'Xuất báo cáo Excel (.xlsx)'}
          </button>
        )}
      </div>
      {errorMsg && <div role="alert" className="p-3 rounded-lg bg-red-50 text-red-700 text-sm">{errorMsg}</div>}{notice && <div role="status" className="p-3 rounded-lg bg-emerald-50 text-emerald-700 text-sm">{notice}</div>}
      <nav aria-label="Menu chức năng Admin" className="rounded-xl border border-slate-200 bg-white p-2 shadow-sm">
        <div className="flex gap-2 overflow-x-auto pb-1">
          {ADMIN_NAV_ITEMS.map((item) => {
            const isActive = activeAdminPage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => { setActiveAdminPage(item.id); setErrorMsg(''); setNotice(''); }}
                className={`min-w-max rounded-lg px-3 py-2 text-left text-sm font-semibold transition sm:flex-1 ${isActive ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'}`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </nav>

      {adminLoading ? (
        <div role="status" className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          <span className="inline-flex items-center gap-2"><span className="h-4 w-4 animate-spin rounded-full border-2 border-blue-600 border-t-transparent" />Đang tải dữ liệu quản trị...</span>
        </div>
      ) : adminDataError ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-5 text-sm text-red-700">
          <p>{adminDataError}</p>
          <button type="button" onClick={loadAdminData} className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-2 font-semibold hover:bg-red-100">Thử tải lại</button>
        </div>
      ) : (
        <>
      {activeAdminPage === 'orders' && orderDetail && <section className="bg-white rounded-xl border p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-bold">Chi tiết đơn {orderDetail.orderCode}</h2><button className="text-blue-700" onClick={() => setOrderDetail(null)}>Đóng</button></div>
        <div className="grid sm:grid-cols-2 gap-2 text-sm"><p>Người nhận: {orderDetail.recipientName} · {orderDetail.recipientPhone}</p><p>Địa chỉ: {orderDetail.shippingAddress}</p><p>Trạng thái: {orderDetail.orderStatus}</p><p>Thanh toán: {orderDetail.paymentMethod} / {orderDetail.paymentStatus}</p><p>Tạm tính: {formatVND(orderDetail.subtotalAmount)}</p><p>Giảm giá: {formatVND(orderDetail.discountAmount)}</p><p className="font-semibold">Tổng tiền: {formatVND(orderDetail.totalAmount)}</p><p>Ghi chú: {orderDetail.note || '—'}</p></div>
        <div className="admin-table-scroll"><table className="w-full text-sm"><thead><tr className="bg-slate-100 text-left"><th className="p-2">Sản phẩm</th><th className="p-2">Cấu hình</th><th className="p-2">SL</th><th className="p-2">Đơn giá</th><th className="p-2">Thành tiền</th></tr></thead><tbody>{orderDetail.items?.map((item) => <tr key={item.id} className="border-t"><td className="p-2">{item.product_name_snapshot}</td><td className="p-2">{item.variant_spec_snapshot}</td><td className="p-2">{item.quantity}</td><td className="p-2">{formatVND(item.unit_price)}</td><td className="p-2">{formatVND(item.line_total)}</td></tr>)}</tbody></table></div>
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Serial/IMEI theo từng dòng sản phẩm</h3><button type="button" disabled={serialGenerateBusy || orderSerialsLoading} onClick={handleGenerateOrderSerials} className="rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{serialGenerateBusy ? 'Đang tự sinh…' : 'Tự sinh mã Serial còn thiếu'}</button></div>
          {orderSerialsLoading && <p role="status" className="text-sm text-slate-500">Đang tải Serial/IMEI của đơn hàng…</p>}
          {orderDetail.items?.map((item) => {
            const assigned = orderWarranties.filter((warranty) => Number(warranty.product_id) === Number(item.product_id)
              && (warranty.variant_id == null ? item.variant_id == null : Number(warranty.variant_id) === Number(item.variant_id)));
            return <div key={item.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-start justify-between gap-2"><div><p className="text-sm font-medium">{item.product_name_snapshot}</p><p className="text-xs text-slate-500">{item.variant_spec_snapshot} · {assigned.length}/{item.quantity} máy đã gắn Serial</p></div></div>
              {assigned.length > 0 && <ul className="my-2 space-y-2">{assigned.map((warranty) => <li key={warranty.id}><form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); handleUpdateOrderSerial(warranty); }}><label className="sr-only" htmlFor={`serial-edit-${warranty.id}`}>Chỉnh Serial/IMEI {warranty.serial_number}</label><input id={`serial-edit-${warranty.id}`} className={`${inputClass} min-w-0 flex-1 font-mono`} value={serialEditDrafts[warranty.id] ?? warranty.serial_number} onChange={(event) => setSerialEditDrafts((current) => ({ ...current, [warranty.id]: event.target.value.toUpperCase() }))} minLength={4} maxLength={50} pattern="[A-Za-z0-9_-]{4,50}" required /><button type="submit" disabled={serialUpdateBusyId !== null} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold disabled:opacity-50">{serialUpdateBusyId === warranty.id ? 'Đang lưu…' : 'Cập nhật Serial'}</button></form></li>)}</ul>}
              {!orderSerialsLoading && assigned.length < Number(item.quantity) && <form className="flex flex-col gap-2 sm:flex-row" onSubmit={(event) => { event.preventDefault(); handleAssignOrderSerial(item); }}>
                <label className="sr-only" htmlFor={`serial-${item.id}`}>Serial/IMEI của {item.product_name_snapshot}</label>
                <input id={`serial-${item.id}`} className={`${inputClass} min-w-0 flex-1`} value={serialDrafts[item.id] || ''} onChange={(event) => setSerialDrafts((current) => ({ ...current, [item.id]: event.target.value.toUpperCase() }))} placeholder="Nhập Serial/IMEI (4–50 ký tự)" minLength={4} maxLength={50} pattern="[A-Za-z0-9_-]{4,50}" required />
                <button type="submit" disabled={serialSavingItemId !== null} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{serialSavingItemId === item.id ? 'Đang gắn…' : 'Gắn Serial'}</button>
              </form>}
            </div>;
          })}
          {!orderDetail.items?.length && <p className="text-sm text-slate-500">Đơn hàng không có dòng sản phẩm.</p>}
        </div>
      </section>}
      {activeAdminPage === 'stats' && <section className="bg-white rounded-xl border p-4 space-y-4">
        <div className="flex flex-wrap items-end gap-3"><div><h2 className="font-bold">Thống kê kinh doanh</h2><p className="text-xs text-slate-500">Doanh thu không tính đơn đã hủy; cảnh báo tồn kho tính theo hiện trạng.</p></div><label className="block text-xs font-medium">Chu kỳ<select className={`${inputClass} mt-1`} value={reportPeriod} onChange={(e) => setReportPeriod(e.target.value)}><option value="day">Ngày</option><option value="week">Tuần</option><option value="month">Tháng</option><option value="year">Năm</option></select></label><label className="block text-xs font-medium">Ngày thuộc kỳ<input className={`${inputClass} mt-1`} type="date" value={reportDate} onChange={(e) => setReportDate(e.target.value)} /></label><span className="text-xs text-slate-500">{summary ? `${summary.startDate} – ${summary.endDate}` : ''}</span></div>
        {reportError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{reportError}</p>}
        {reportSuccess && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{reportSuccess}</p>}
        {reportLoading && <p className="text-sm text-slate-500">Đang tải số liệu…</p>}
        {summary && <><div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3 tabular-nums"><div className="rounded-xl border p-4"><div className="text-xs text-slate-500">Tổng doanh thu</div><div className="mt-1 text-xl font-bold text-red-600">{formatVND(summary.totalRevenue)}</div></div><div className="rounded-xl border p-4"><div className="text-xs text-slate-500">Tổng đơn hàng</div><div className="mt-1 text-xl font-bold">{summary.totalOrders}</div></div><div className="rounded-xl border p-4"><div className="text-xs text-slate-500">Đơn hoàn thành</div><div className="mt-1 text-xl font-bold">{summary.completedOrders}</div></div><div className="rounded-xl border p-4"><div className="text-xs text-slate-500">Biến thể sắp hết (≤ 5)</div><div className="mt-1 text-xl font-bold text-amber-600">{summary.lowStock?.length || 0}</div></div></div>
          {!summary.hasData && <p className="rounded-lg bg-slate-50 p-3 text-sm text-slate-600">Không có đơn hàng trong khoảng thời gian này. Các chỉ số đơn hàng bằng 0; cảnh báo kho vẫn phản ánh tồn kho hiện tại.</p>}
          <div className="grid lg:grid-cols-2 gap-4"><div className="admin-table-scroll"><h3 className="mb-2 text-sm font-semibold">Laptop bán chạy trong kỳ</h3><table className="w-full text-sm"><thead><tr className="bg-slate-100 text-left"><th className="p-2">Laptop</th><th className="p-2">Đã bán</th></tr></thead><tbody>{summary.topProducts?.map((p) => <tr key={p.product_id} className="border-t"><td className="p-2">{p.product_name}</td><td className="p-2">{p.sold_quantity}</td></tr>)}</tbody></table>{!summary.topProducts?.length && <p className="p-2 text-sm text-slate-500">Chưa có sản phẩm bán ra trong kỳ.</p>}</div><div className="admin-table-scroll"><h3 className="mb-2 text-sm font-semibold">Cảnh báo sản phẩm sắp hết</h3><table className="w-full text-sm"><thead><tr className="bg-slate-100 text-left"><th className="p-2">Laptop / cấu hình</th><th className="p-2">SKU</th><th className="p-2">Tồn</th></tr></thead><tbody>{summary.lowStock?.map((p) => <tr key={p.variant_id} className="border-t"><td className="p-2">{p.product_name}<span className="block text-xs text-slate-500">{[p.cpu, p.ram, p.ssd, p.color].filter(Boolean).join(' / ')}</span></td><td className="p-2 font-mono">{p.sku}</td><td className="p-2 font-semibold text-amber-700">{p.stock_quantity}</td></tr>)}</tbody></table>{!summary.lowStock?.length && <p className="p-2 text-sm text-slate-500">Không có biến thể nào sắp hết hàng.</p>}</div></div>
        </>}
      </section>}

      {activeAdminPage === 'categories' && <section className="bg-white rounded-xl border p-4 space-y-4"><h2 className="font-bold">Danh mục / hãng</h2><form onSubmit={handleCategorySubmit} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
        {field('Tên danh mục', categoryForm.name, (v) => setCategoryForm((p) => ({ ...p, name: v })), 'text', true, { maxLength: 100 })}{field('Hãng', categoryForm.brand, (v) => setCategoryForm((p) => ({ ...p, brand: v })), 'text', false, { maxLength: 100 })}{field('Mô tả', categoryForm.description, (v) => setCategoryForm((p) => ({ ...p, description: v })))}<button disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-white text-sm disabled:opacity-50">{editingCategory ? 'Lưu danh mục' : 'Thêm danh mục'}</button>
      </form><div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="bg-slate-100 text-left"><th className="p-2">Tên</th><th className="p-2">Hãng</th><th className="p-2">Sản phẩm</th><th className="p-2">Thao tác</th></tr></thead><tbody>{categories.map((c) => <tr key={c.id} className="border-t"><td className="p-2">{c.name}</td><td className="p-2">{c.brand || '—'}</td><td className="p-2">{c.product_count}</td><td className="p-2 space-x-2"><button type="button" className="text-blue-700" onClick={() => { setEditingCategory(c.id); setCategoryForm({ name: c.name, brand: c.brand || '', description: c.description || '' }); }}>Sửa</button>{Number(c.product_count) === 0 && <button type="button" className="text-red-700" onClick={async () => { if (!window.confirm('Xóa danh mục này?')) return; setErrorMsg(''); setNotice(''); try { await catalogApi.deleteCategory(c.id); setNotice('Đã xóa danh mục.'); await loadAdminData(); } catch (e) { setErrorMsg(messageFrom(e)); } }}>Xóa</button>}</td></tr>)}</tbody></table>{!categories.length && <p className="p-3 text-sm text-slate-500">Chưa có danh mục.</p>}</div></section>}

      {activeAdminPage === 'products' && <>
      <section className="bg-white rounded-xl border p-4 space-y-4"><h2 className="font-bold">{editingProduct ? 'Sửa laptop' : 'Thêm laptop'}</h2><form onSubmit={handleProductSubmit} className="space-y-4"><div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <label className="block text-xs font-medium">Danh mục<select className={`${inputClass} mt-1`} required value={productForm.categoryId} onChange={(e) => setProductField('categoryId', e.target.value)}><option value="">Chọn danh mục</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
        {field('Tên laptop', productForm.name, (v) => setProductField('name', v), 'text', true, { maxLength: 150 })}{field('Hãng', productForm.brand, (v) => setProductField('brand', v), 'text', true, { maxLength: 100 })}{field('Loại sử dụng', productForm.usageType, (v) => setProductField('usageType', v))}{field('Giá niêm yết (₫)', productForm.basePrice, (v) => setProductField('basePrice', v), 'number', true, { min: 1 })}{field('Giá gốc (₫)', productForm.originalPrice, (v) => setProductField('originalPrice', v), 'number', false, { min: 0 })}{field('URL ảnh hiện tại', productForm.thumbnailUrl, (v) => setProductField('thumbnailUrl', v), 'url')}
        <label className="block text-xs font-medium">Tải ảnh (JPG/PNG/WEBP, tối đa 15 MB)<input className={`${inputClass} mt-1`} type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => onImageChange(e.target.files?.[0])} /></label>
        <label className="block text-xs font-medium sm:col-span-2">Mô tả<textarea className={`${inputClass} mt-1`} rows="2" value={productForm.description} onChange={(e) => setProductField('description', e.target.value)} /></label>
      </div>{!editingProduct && <div className="space-y-3"><h3 className="font-semibold text-sm">Biến thể đầu tiên</h3>{variantFields(true)}</div>}<div className="flex gap-2"><button disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-white text-sm disabled:opacity-50">{busy ? 'Đang lưu…' : editingProduct ? 'Lưu sản phẩm' : 'Thêm sản phẩm'}</button>{editingProduct && <button type="button" className="rounded-lg border px-4 py-2 text-sm" onClick={() => { setEditingProduct(null); setProductForm(EMPTY_PRODUCT); }}>Hủy sửa</button>}</div></form></section>

      <section className="bg-white rounded-xl border p-4">
        <h2 className="font-bold text-sm mb-3">Sản phẩm ({products.length})</h2>
        <div className="admin-product-table-scroll"><table className="w-full min-w-[1280px] table-fixed text-xs sm:text-sm">
          <thead><tr className="bg-slate-100 text-left"><th className="w-[15%] p-2">Tên laptop</th><th className="w-[10%] p-2">Hãng</th><th className="w-[14%] p-2">Danh mục</th><th className="w-[12%] p-2">Giá từ</th><th className="w-[10%] p-2">Số biến thể</th><th className="w-[8%] p-2">Tồn kho</th><th className="w-[11%] p-2">Trạng thái</th><th className="w-[400px] p-2 whitespace-nowrap">Thao tác</th></tr></thead>
          <tbody>
            {products.map((p) => (
              <React.Fragment key={p.id}>
                <tr className="border-t">
                  <td className="break-words p-2 font-medium">{p.name}</td>
                  <td className="break-words p-2">{p.brand || '—'}</td>
                  <td className="break-words p-2">{p.category_name || '—'}</td>
                  <td className="p-2 text-red-600">{formatVND(p.base_price)}</td>
                  <td className="p-2 text-center">{p.variants?.length || 0}</td>
                  <td className="p-2 text-center">{p.variants?.reduce((n, v) => n + Number(v.stock_quantity || 0), 0) || 0}</td>
                  <td className="p-2">
                    <span className={`rounded-full px-2 py-1 text-xs font-semibold ${Number(p.status) === 1 ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                      {Number(p.status) === 1 ? 'Đang hiển thị' : 'Đang ẩn'}
                    </span>
                  </td>
                  <td className="p-2 whitespace-nowrap"><div className="flex flex-nowrap items-center gap-3 whitespace-nowrap">
                      <button className="text-blue-700" onClick={() => startEditProduct(p)}>Sửa</button>
                      <button
                        type="button"
                        disabled={Boolean(productStatusChangingId)}
                        onClick={() => handleProductStatusChange(p)}
                        className="text-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        {productStatusChangingId === p.id ? 'Đang cập nhật...' : Number(p.status) === 1 ? 'Ẩn sản phẩm' : 'Hiện sản phẩm'}
                      </button>
                      <button className="text-blue-700" onClick={() => { setSelectedProduct(selectedProduct === p.id ? null : p.id); setEditingVariant(null); setVariantForm(EMPTY_VARIANT); }}>{selectedProduct === p.id ? 'Đóng biến thể' : 'Quản lý biến thể'}</button>
                      <button type="button" className="text-red-700" onClick={async () => { if (!window.confirm('Xóa cứng sản phẩm? Sản phẩm đã có đơn hàng không thể xóa.')) return; setErrorMsg(''); setNotice(''); try { await catalogApi.deleteProduct(p.id); setNotice('Đã xóa sản phẩm.'); await loadAdminData(); } catch (e) { setErrorMsg(messageFrom(e)); } }}>Xóa</button>
                    </div>
                  </td>
                </tr>
                {selectedProduct === p.id && (
                  <tr>
                    <td colSpan="8" className="p-3 bg-slate-50">
                      <div className="space-y-3">
                        {p.variants?.map((v) => (
                          <div key={v.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-xs">
                            <span>{v.cpu} · {v.ram} · {v.ssd} · {v.color} | nhập {formatVND(v.import_price)} | bán {formatVND(v.price)} | tồn {v.stock_quantity} | {Number(v.status) ? 'Đang bán' : 'Ngừng'}</span>
                            <span className="space-x-3">
                              <button className="text-blue-700" onClick={() => { setEditingVariant(v.id); setVariantForm({ sku: v.sku, cpu: v.cpu, ram: v.ram, ssd: v.ssd, gpu: v.gpu || '', screen: v.screen || '', color: v.color || '', importPrice: String(v.import_price), price: String(v.price), stockQuantity: String(v.stock_quantity) }); }}>Sửa</button>
                              <button type="button" className="text-amber-700" onClick={async () => { const nextStatus = Number(v.status) ? 0 : 1; setErrorMsg(''); setNotice(''); try { await catalogApi.updateVariantStatus(p.id, v.id, nextStatus); setNotice(nextStatus ? 'Đã kích hoạt biến thể.' : 'Đã ngừng kinh doanh biến thể.'); await loadAdminData(); } catch (e) { setErrorMsg(messageFrom(e)); } }}>{Number(v.status) ? 'Ngừng' : 'Kích hoạt'}</button>
                            </span>
                          </div>
                        ))}
                        <form onSubmit={submitVariant} className="space-y-3">
                          <h4 className="font-semibold text-sm">{editingVariant ? 'Sửa biến thể' : 'Thêm biến thể'}</h4>
                          {variantFields(false)}
                          <button disabled={busy} className="rounded-lg bg-slate-800 px-3 py-2 text-white text-sm">{editingVariant ? 'Lưu biến thể' : 'Thêm biến thể'}</button>
                          {editingVariant && <button type="button" className="ml-2 border rounded-lg px-3 py-2 text-sm" onClick={() => { setEditingVariant(null); setVariantForm(EMPTY_VARIANT); }}>Hủy</button>}
                        </form>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            ))}
          </tbody>
        </table>
        {!products.length && <p className="p-3 text-sm text-slate-500">Chưa có sản phẩm.</p>}
        </div>
      </section>
      </>}

      {activeAdminPage === 'orders' && <section className="bg-white rounded-xl border p-4 admin-table-scroll">
        <h2 className="font-bold text-sm mb-3">Quản lý đơn hàng ({orders.length})</h2>
        <table className="w-full text-xs sm:text-sm">
          <thead><tr className="bg-slate-100 text-left"><th className="p-2">Mã đơn</th><th className="p-2">Khách hàng</th><th className="p-2">Tổng tiền</th><th className="p-2">Thanh toán</th><th className="p-2">Trạng thái</th><th className="p-2">Thao tác</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td className="p-2 border font-mono">{o.order_code}</td>
                <td className="p-2 border">{o.recipient_name} ({o.recipient_phone})</td>
                <td className="p-2 border text-red-600">{formatVND(o.total_amount)}</td>
                <td className="p-2 border">{o.payment_method} / {o.payment_status}</td>
                <td className="p-2 border">{o.order_status}</td>
                <td className="p-2 border">
                  <div className="flex flex-wrap gap-1">
                    <button type="button" disabled={orderDetailLoadingId === o.id} onClick={() => openOrderDetail(o.id)} className="px-2 py-1 rounded border disabled:opacity-50">{orderDetailLoadingId === o.id ? 'Đang tải…' : 'Chi tiết'}</button>
                    {o.payment_status !== 'PAID' && o.order_status !== 'CANCELLED' && (
                      <button
                        type="button"
                        disabled={Boolean(orderActionId)}
                        onClick={() => handleConfirmOrderPayment(o)}
                        className="px-2 py-1 rounded bg-emerald-600 text-white disabled:opacity-50"
                      >
                        {orderActionId === o.id ? 'Đang xác nhận...' : 'Xác nhận đã thanh toán'}
                      </button>
                    )}
                    {(ORDER_TRANSITIONS[o.order_status] || []).map((nextStatus) => (
                      <button
                        key={nextStatus}
                        type="button"
                        disabled={Boolean(orderActionId)}
                        onClick={() => handleStatusChange(o.id, nextStatus)}
                        className={`px-2 py-1 rounded text-white disabled:cursor-not-allowed disabled:opacity-50 ${nextStatus === 'CANCELLED' ? 'bg-red-600' : 'bg-blue-600'}`}
                      >
                        {orderActionId === o.id ? 'Đang cập nhật…' : ({ CONFIRMED: 'Duyệt', PACKING: 'Đóng gói', SHIPPING: 'Giao hàng', COMPLETED: 'Hoàn tất', CANCELLED: 'Hủy' })[nextStatus]}
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!orders.length && <p className="p-3 text-sm text-slate-500">Chưa có đơn hàng.</p>}
      </section>}
      {activeAdminPage === 'coupons' && <section className="bg-white rounded-xl border p-4 space-y-4">
        <h2 className="font-bold">Quản lý khuyến mãi / voucher</h2>
        <form onSubmit={handleCouponSubmit} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          {field('Mã giảm giá', couponForm.code, (v) => setCouponForm((p) => ({ ...p, code: v.toUpperCase() })), 'text', true, { maxLength: 60 })}
          <label className="block text-xs font-medium">Loại giảm<select className={`${inputClass} mt-1`} value={couponForm.discountType} onChange={(e) => setCouponForm((p) => ({ ...p, discountType: e.target.value }))}><option value="FIXED">Số tiền</option><option value="PERCENT">Phần trăm</option></select></label>
          {field(couponForm.discountType === 'PERCENT' ? 'Mức giảm (%)' : 'Mức giảm (₫)', couponForm.discountValue, (v) => setCouponForm((p) => ({ ...p, discountValue: v })), 'number', true, { min: 0.01, max: couponForm.discountType === 'PERCENT' ? 100 : undefined, step: 'any' })}
          {field('Đơn tối thiểu (₫)', couponForm.minOrderAmount, (v) => setCouponForm((p) => ({ ...p, minOrderAmount: v })), 'number', true, { min: 0 })}
          {field('Giảm tối đa (₫, tùy chọn)', couponForm.maxDiscountAmount, (v) => setCouponForm((p) => ({ ...p, maxDiscountAmount: v })), 'number', false, { min: 0.01 })}
          {field('Tổng lượt dùng', couponForm.quantity, (v) => setCouponForm((p) => ({ ...p, quantity: v })), 'number', true, { min: 1, step: 1 })}
          {field('Bắt đầu', couponForm.startDate, (v) => setCouponForm((p) => ({ ...p, startDate: v })), 'datetime-local', true)}
          {field('Kết thúc', couponForm.endDate, (v) => setCouponForm((p) => ({ ...p, endDate: v })), 'datetime-local', true)}
          {field('Mô tả', couponForm.description, (v) => setCouponForm((p) => ({ ...p, description: v })), 'text', false, { maxLength: 255 })}
          <button disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-white text-sm disabled:opacity-50">{busy ? 'Đang lưu…' : editingCoupon ? 'Lưu mã' : 'Tạo mã'}</button>
          {editingCoupon && <button type="button" className="rounded-lg border px-4 py-2 text-sm" onClick={() => { setEditingCoupon(null); setCouponForm(createEmptyCoupon()); }}>Hủy sửa</button>}
        </form>
        <div className="admin-table-scroll"><table className="w-full text-sm"><thead><tr className="bg-slate-100 text-left"><th className="p-2">Mã</th><th className="p-2">Mức giảm</th><th className="p-2">Đã dùng / lượt</th><th className="p-2">Thời gian</th><th className="p-2">Trạng thái</th><th className="p-2">Thao tác</th></tr></thead><tbody>{coupons.map((c) => <tr key={c.id} className="border-t"><td className="p-2 font-mono font-semibold">{c.code}</td><td className="p-2">{c.discount_type === 'PERCENT' ? `${c.discount_value}%` : formatVND(c.discount_value)}</td><td className="p-2">{c.used_count} / {c.quantity}</td><td className="p-2">{dateTimeInput(c.start_date).replace('T', ' ')} – {dateTimeInput(c.end_date).replace('T', ' ')}</td><td className="p-2">{Number(c.status) ? 'Đang áp dụng' : 'Đã ngừng'}</td><td className="p-2 space-x-3"><button type="button" className="text-blue-700" onClick={() => editCoupon(c)}>Sửa</button><button type="button" className="text-amber-700" onClick={async () => { const nextStatus = Number(c.status) ? 0 : 1; setErrorMsg(''); setNotice(''); try { await orderApi.updateCouponStatus(c.id, nextStatus); setNotice(nextStatus ? 'Đã kích hoạt mã giảm giá.' : 'Đã ngừng mã giảm giá.'); await loadAdminData(); } catch (e) { setErrorMsg(messageFrom(e)); } }}>{Number(c.status) ? 'Ngừng' : 'Kích hoạt'}</button></td></tr>)}</tbody></table>{!coupons.length && <p className="p-3 text-sm text-slate-500">Chưa có mã giảm giá.</p>}</div>
      </section>}

      {activeAdminPage === 'warranties' && <section className="bg-white rounded-xl border p-4 space-y-4">
        <h2 className="font-bold">Quản lý bảo hành</h2>
        <form onSubmit={(e) => { e.preventDefault(); setWarrantyQuery(warrantySearchInput.trim()); }} className="flex flex-wrap gap-2"><input className={`${inputClass} max-w-md`} value={warrantySearchInput} onChange={(e) => setWarrantySearchInput(e.target.value)} placeholder="Tìm Serial/IMEI hoặc mã đơn hàng" maxLength={100} /><button className="rounded-lg bg-slate-800 px-4 py-2 text-white text-sm">Tìm</button><button type="button" className="rounded-lg border px-4 py-2 text-sm" onClick={() => { setWarrantySearchInput(''); setWarrantyQuery(''); }}>Xóa lọc</button></form>
        <form onSubmit={handleWarrantySubmit} className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 items-end">
          {!editingWarranty && <>
            {field('Serial / IMEI', warrantyForm.serialNumber, (v) => setWarrantyForm((p) => ({ ...p, serialNumber: v.toUpperCase() })), 'text', true, { minLength: 4, maxLength: 50 })}
            <label className="block text-xs font-medium">Sản phẩm<select className={`${inputClass} mt-1`} required value={warrantyForm.productId} onChange={(e) => setWarrantyForm((p) => ({ ...p, productId: e.target.value, variantId: '' }))}><option value="">Chọn sản phẩm</option>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
            <label className="block text-xs font-medium">Biến thể<select className={`${inputClass} mt-1`} value={warrantyForm.variantId} onChange={(e) => setWarrantyForm((p) => ({ ...p, variantId: e.target.value }))}><option value="">Không chọn</option>{(products.find((p) => String(p.id) === String(warrantyForm.productId))?.variants || []).map((v) => <option key={v.id} value={v.id}>{v.cpu} / {v.ram} / {v.ssd} / {v.color}</option>)}</select></label>
            {field('Mã đơn hàng (tùy chọn)', warrantyForm.orderId, (v) => setWarrantyForm((p) => ({ ...p, orderId: v })))}
            {field('SĐT khách hàng', warrantyForm.customerPhone, (v) => setWarrantyForm((p) => ({ ...p, customerPhone: v })), 'tel')}
          </>}
          {field('Ngày bắt đầu', warrantyForm.startDate, (v) => setWarrantyForm((p) => ({ ...p, startDate: v })), 'date', true)}
          {field('Ngày hết hạn', warrantyForm.endDate, (v) => setWarrantyForm((p) => ({ ...p, endDate: v })), 'date', true)}
          <label className="block text-xs font-medium">Trạng thái<select className={`${inputClass} mt-1`} value={warrantyForm.status} onChange={(e) => setWarrantyForm((p) => ({ ...p, status: e.target.value }))}>{[['ACTIVE','Đang bảo hành'],['IN_SERVICE','Đang sửa chữa'],['EXPIRED','Hết hạn'],['VOID','Đã hủy']].map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
          <label className="block text-xs font-medium sm:col-span-2">Ghi chú<textarea className={`${inputClass} mt-1`} rows="2" maxLength={2000} value={warrantyForm.note} onChange={(e) => setWarrantyForm((p) => ({ ...p, note: e.target.value }))} /></label>
          <button disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-white text-sm disabled:opacity-50">{editingWarranty ? 'Lưu bảo hành' : 'Tiếp nhận bảo hành'}</button>
          {editingWarranty && <button type="button" className="rounded-lg border px-4 py-2 text-sm" onClick={() => { setEditingWarranty(null); setWarrantyForm(createEmptyWarranty()); }}>Hủy sửa</button>}
        </form>
        <div className="admin-table-scroll"><table className="w-full text-sm"><thead><tr className="bg-slate-100 text-left"><th className="p-2">Serial</th><th className="p-2">Đơn hàng</th><th className="p-2">Sản phẩm / cấu hình</th><th className="p-2">Thời hạn</th><th className="p-2">Trạng thái</th><th className="p-2">Thao tác</th></tr></thead><tbody>{warranties.map((w) => <tr key={w.id} className="border-t"><td className="p-2 font-mono">{w.serial_number}</td><td className="p-2">{w.order_code || '—'}</td><td className="p-2">{w.product_name}<br /><span className="text-xs text-slate-500">{[w.cpu, w.ram, w.ssd].filter(Boolean).join(' / ')}</span></td><td className="p-2">{String(w.start_date).slice(0, 10)} – {String(w.end_date).slice(0, 10)}</td><td className="p-2">{{ ACTIVE: 'Đang bảo hành', IN_SERVICE: 'Đang sửa chữa', EXPIRED: 'Hết hạn', VOID: 'Đã hủy' }[w.status] || w.status}</td><td className="p-2"><button className="text-blue-700" onClick={() => { setEditingWarranty(w.id); setWarrantyForm({ ...createEmptyWarranty(), serialNumber: w.serial_number, productId: String(w.product_id), variantId: w.variant_id ? String(w.variant_id) : '', orderId: w.order_code || '', customerPhone: w.customer_phone || '', startDate: String(w.start_date).slice(0, 10), endDate: String(w.end_date).slice(0, 10), status: w.status, note: w.note || '' }); }}>Sửa</button></td></tr>)}</tbody></table>{!warranties.length && <p className="p-3 text-sm text-slate-500">Không tìm thấy bản ghi bảo hành.</p>}</div>
      </section>}

        </>
      )}
    </div>
  );
}
