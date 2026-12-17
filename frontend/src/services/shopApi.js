import api from './api';

export const authApi = {
  login: (payload) => api.post('/auth/login', payload),
  register: (payload) => api.post('/auth/register', payload),
  logout: () => api.post('/auth/logout'),
  me: () => api.get('/auth/me'),
  updateProfile: (payload) => api.patch('/auth/me', payload),
  changePassword: (payload) => api.patch('/auth/password', payload),
};

export const catalogApi = {
  getCategories: () => api.get('/categories'),
  createCategory: (payload) => api.post('/categories', payload),
  getAdminCategories: () => api.get('/categories/admin'),
  updateCategory: (id, payload) => api.put(`/categories/${id}`, payload),
  deleteCategory: (id) => api.delete(`/categories/${id}`),
  getProducts: (params) => api.get('/products', { params }),
  getProductFilters: () => api.get('/products/filters'),
  getFeaturedProducts: () => api.get('/products/featured'),
  compareProducts: (ids) => api.get('/products/compare', { params: { ids: ids.join(',') } }),
  getProductDetail: (id) => api.get(`/products/${id}`),
  createProduct: (payload) => api.post('/products', payload),
  getAdminProducts: () => api.get('/products/admin'),
  updateProduct: (id, payload) => api.put(`/products/${id}`, payload),
  updateProductStatus: (id, status) => api.patch(`/products/${id}/status`, { status }),
  deleteProduct: (id) => api.delete(`/products/${id}`),
  addVariant: (id, payload) => api.post(`/products/${id}/variants`, payload),
  updateVariant: (id, variantId, payload) => api.put(`/products/${id}/variants/${variantId}`, payload),
  updateVariantStatus: (id, variantId, status) => api.patch(`/products/${id}/variants/${variantId}/status`, { status }),
  uploadProductImage: async (file) => {
    const response = await api.post('/uploads/product-image', file, { headers: { 'Content-Type': file.type } });
    const serverOrigin = api.defaults.baseURL.replace(/\/api\/v1\/?$/, '');
    response.data.data.url = new URL(response.data.data.url, serverOrigin).toString();
    return response;
  },
};

export const favoritesApi = {
  list: () => api.get('/favorites'),
  add: (productId) => api.post('/favorites', { productId }),
  toggle: (productId) => api.post('/favorites/toggle', { productId }),
  remove: (productId) => api.delete(`/favorites/${productId}`),
};

export const cartApi = {
  get: () => api.get('/cart'),
  preview: (items) => api.post('/cart/preview', { items }),
  addItem: (payload) => api.post('/cart/items', payload),
  updateItem: (variantId, quantity) => api.patch(`/cart/items/${variantId}`, { quantity }),
  removeItem: (variantId) => api.delete(`/cart/items/${variantId}`),
  clear: () => api.delete('/cart'),
};

export const orderApi = {
  createOrder: (payload) => api.post('/orders', payload),
  getOrders: () => api.get('/orders'),
  getMyOrders: (params) => api.get('/orders/my', { params }),
  cancelMyOrder: (id) => api.patch(`/orders/${encodeURIComponent(id)}/cancel`),
  confirmReceived: (id) => api.patch(`/orders/${encodeURIComponent(id)}/received`),
  getOrderDetail: (identifier) => api.get(`/orders/${encodeURIComponent(identifier)}`),
  updateOrderStatus: (id, payload) => api.patch(`/orders/${id}/status`, payload),
  getAdminOrderDetail: (id) => api.get(`/orders/admin/${encodeURIComponent(id)}`),
  createVietQR: (orderCode) => api.post(`/payments/vietqr/${orderCode}`),
  getPaymentStatus: (orderCode) => api.get(`/payments/status/${orderCode}`),
  confirmPayment: (payload) => api.post('/payments/confirm', payload),
  getCoupons: () => api.get('/coupons'),
  applyCoupon: (payload) => api.post('/coupons/apply', payload),
  createCoupon: (payload) => api.post('/coupons', payload),
  getAdminCoupons: () => api.get('/coupons/admin'),
  updateCoupon: (id, payload) => api.put(`/coupons/${id}`, payload),
  updateCouponStatus: (id, status) => api.patch(`/coupons/${id}/status`, { status }),
};

export const warrantyApi = {
  lookup: (q) => api.get('/warranties/lookup', { params: { q } }),
  listAdmin: (q = '') => api.get('/warranties/admin', { params: { q } }),
  create: (payload) => api.post('/warranties/admin', payload),
  update: (id, payload) => api.patch(`/warranties/${id}`, payload),
};

export const statsApi = {
  getSummary: (params) => api.get('/statistics/summary', { params }),
  exportExcel: (params) => api.get('/statistics/export-xlsx', { params, responseType: 'blob' }),
};

export const promotionsApi = {
  getPublic: () => api.get('/promotions/public'),
  getAdmin: () => api.get('/promotions/admin'),
  updateFlashSale: (payload) => api.put('/promotions/admin/flash-sale', payload),
  createBanner: (payload) => api.post('/promotions/admin/banners', payload),
  updateBanner: (id, payload) => api.put(`/promotions/admin/banners/${id}`, payload),
  deleteBanner: (id) => api.delete(`/promotions/admin/banners/${id}`),
};
