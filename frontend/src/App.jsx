import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Navbar from './components/Navbar';
import ProductCard from './components/ProductCard';
import FlashSaleBanner from './components/FlashSaleBanner';
import ProductFilters from './components/ProductFilters';
import ProductDetailModal from './components/ProductDetailModal';
import FavoritesModal from './components/FavoritesModal';
import CompareModal from './components/CompareModal';
import CartCheckoutModal from './components/CartCheckoutModal';
import CartView from './components/CartView';
import AuthModal from './components/AuthModal';
import AccountModal from './components/AccountModal';
import WarrantyLookupView from './components/WarrantyLookupView';
import OrderTrackingView from './components/OrderTrackingView';
import AdminDashboardView from './components/AdminDashboardView';
import { authApi, cartApi, catalogApi, favoritesApi, promotionsApi } from './services/shopApi';
import { formatVND } from './utils/format';

const DEFAULT_FILTERS = {
  keyword: '',
  brand: '',
  categoryId: '',
  usageType: '',
  minPrice: '',
  maxPrice: '',
  cpu: '',
  ram: '',
  ssd: '',
  vga: '',
  screen: '',
  sort: 'featured',
  page: 1,
  limit: 12,
};

function parseFiltersFromUrl() {
  if (typeof window === 'undefined') return { ...DEFAULT_FILTERS };
  const params = new URLSearchParams(window.location.search);
  const pageNum = Number(params.get('page') || 1);
  const limitNum = Number(params.get('limit') || 12);
  return {
    keyword: params.get('keyword') || '',
    brand: params.get('brand') || '',
    categoryId: params.get('categoryId') || '',
    usageType: params.get('usageType') || '',
    minPrice: params.get('minPrice') || '',
    maxPrice: params.get('maxPrice') || '',
    cpu: params.get('cpu') || '',
    ram: params.get('ram') || '',
    ssd: params.get('ssd') || '',
    vga: params.get('vga') || '',
    screen: params.get('screen') || '',
    sort: params.get('sort') || 'featured',
    page: Number.isInteger(pageNum) && pageNum >= 1 ? pageNum : 1,
    limit: Number.isInteger(limitNum) && limitNum > 0 ? limitNum : 12,
  };
}

function syncFiltersToUrl(filters) {
  if (typeof window === 'undefined') return;
  const params = new URLSearchParams();
  Object.entries(filters).forEach(([key, val]) => {
    if (key === 'sort' && val === 'featured') return;
    if (key === 'page' && Number(val) === 1) return;
    if (key === 'limit' && Number(val) === 12) return;
    if (val !== '' && val !== null && val !== undefined) {
      params.set(key, String(val));
    }
  });
  const queryStr = params.toString();
  const nextUrl = `${window.location.pathname}${queryStr ? `?${queryStr}` : ''}`;
  window.history.replaceState(null, '', nextUrl);
}

export default function App() {
  const [filters, setFilters] = useState(parseFiltersFromUrl);
  const [keywordInput, setKeywordInput] = useState(() => parseFiltersFromUrl().keyword);
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState({ page: 1, limit: 12, total: 0, totalPages: 1 });
  const [categories, setCategories] = useState([]);
  const [filterOptions, setFilterOptions] = useState(null);
  const [showcase, setShowcase] = useState({ featured: [], bestsellers: [], flashSale: [] });
  const [promotions, setPromotions] = useState({
    flashSale: { active: false, title: 'FLASH SALE HÔM NAY', endAt: null },
    banners: [],
  });
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [priceError, setPriceError] = useState('');
  const [cartItems, setCartItems] = useState(() => {
    try {
      const saved = localStorage.getItem('nt_cart');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartLoadError, setCartLoadError] = useState('');
  const [favoritesOpen, setFavoritesOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [viewMode, setViewMode] = useState('storefront');
  const [detailProduct, setDetailProduct] = useState(null);
  const [compareList, setCompareList] = useState([]);
  const [noticeMsg, setNoticeMsg] = useState('');
  const [noticeType, setNoticeType] = useState('info');
  const [favorites, setFavorites] = useState(() => {
    try {
      const saved = localStorage.getItem('nt_favorites');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const catalogSectionRef = useRef(null);

  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('nt_user') || sessionStorage.getItem('nt_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const refreshServerCart = useCallback(async () => {
    if (!user) {
      setCartLoading(false);
      setCartLoadError('');
      return;
    }
    setCartLoading(true);
    setCartLoadError('');
    try {
      const res = await cartApi.get();
      const serverItems = res?.data?.data?.items;
      if (Array.isArray(serverItems)) setCartItems(serverItems);
    } catch (err) {
      setCartLoadError(err.response?.data?.message || 'Không thể tải giỏ hàng. Vui lòng thử lại.');
    } finally {
      setCartLoading(false);
    }
  }, [user]);

  const fetchMetadata = useCallback(async () => {
    try {
      const [catRes, optRes, featRes, promoRes] = await Promise.all([
        catalogApi.getCategories(),
        catalogApi.getProductFilters(),
        catalogApi.getFeaturedProducts(),
        promotionsApi.getPublic(),
      ]);
      setCategories(catRes?.data?.data || []);
      setFilterOptions(optRes?.data?.data || null);
      setShowcase(featRes?.data?.data || { featured: [], bestsellers: [], flashSale: [] });
      if (promoRes?.data?.data) {
        setPromotions(promoRes.data.data);
      }
    } catch {
      // Keep UI usable even if auxiliary metadata partially fails
    }
  }, []);

  const fetchProducts = useCallback(async (activeFilters) => {
    setLoading(true);
    setErrorMsg('');
    setPriceError('');

    if (
      activeFilters.minPrice !== '' &&
      activeFilters.maxPrice !== '' &&
      Number(activeFilters.minPrice) > Number(activeFilters.maxPrice)
    ) {
      setPriceError('Giá tối thiểu không được lớn hơn giá tối đa.');
      setErrorMsg('Giá tối thiểu (minPrice) không được lớn hơn giá tối đa (maxPrice).');
      setLoading(false);
      return;
    }

    try {
      const params = {
        page: activeFilters.page,
        limit: activeFilters.limit,
        sort: activeFilters.sort,
      };
      if (activeFilters.keyword.trim()) params.keyword = activeFilters.keyword.trim();
      if (activeFilters.brand) params.brand = activeFilters.brand;
      if (activeFilters.categoryId) params.categoryId = activeFilters.categoryId;
      if (activeFilters.usageType) params.usageType = activeFilters.usageType;
      if (activeFilters.minPrice !== '') params.minPrice = activeFilters.minPrice;
      if (activeFilters.maxPrice !== '') params.maxPrice = activeFilters.maxPrice;
      if (activeFilters.cpu) params.cpu = activeFilters.cpu;
      if (activeFilters.ram) params.ram = activeFilters.ram;
      if (activeFilters.ssd) params.ssd = activeFilters.ssd;
      if (activeFilters.vga) params.vga = activeFilters.vga;
      if (activeFilters.screen) params.screen = activeFilters.screen;

      const res = await catalogApi.getProducts(params);
      const list = (res?.data?.data || []).filter((p) => Number(p.status) !== 0);
      setProducts(list);
      setMeta(
        res?.data?.meta || {
          page: activeFilters.page,
          limit: activeFilters.limit,
          total: list.length,
          totalPages: 1,
        }
      );
    } catch (err) {
      const msg = err.response?.data?.message || 'Không thể tải danh sách sản phẩm.';
      const priceErr = err.response?.data?.errors?.find((e) => e.field === 'priceRange');
      if (priceErr) setPriceError(priceErr.message);
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  const prevViewModeRef = useRef(viewMode);
  useEffect(() => {
    if (prevViewModeRef.current === 'admin' && viewMode === 'storefront') {
      fetchMetadata();
      fetchProducts(filters);
    }
    prevViewModeRef.current = viewMode;
  }, [viewMode, fetchMetadata, fetchProducts, filters]);

  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  useEffect(() => {
    syncFiltersToUrl(filters);
    fetchProducts(filters);
  }, [filters, fetchProducts]);

  useEffect(() => {
    const token = localStorage.getItem('nt_token') || sessionStorage.getItem('nt_token');
    if (!token) return;

    authApi
      .me()
      .then((res) => {
        const freshUser = res?.data?.data;
        if (!freshUser) return;
        setUser(freshUser);
        if (localStorage.getItem('nt_token')) {
          localStorage.setItem('nt_user', JSON.stringify(freshUser));
        } else {
          sessionStorage.setItem('nt_user', JSON.stringify(freshUser));
        }
      })
      .catch((err) => {
        if (err.response?.status === 401 || err.response?.status === 403) {
          localStorage.removeItem('nt_token');
          localStorage.removeItem('nt_user');
          sessionStorage.removeItem('nt_token');
          sessionStorage.removeItem('nt_user');
          setUser(null);
          setViewMode('storefront');
        }
      });
  }, []);

  const updateFilter = (field, value) => {
    setFilters((prev) => ({
      ...prev,
      [field]: value,
      page: field === 'page' ? value : 1,
    }));
  };

  const handleApplyPriceRange = (minPrice, maxPrice) => {
    setPriceError('');
    setFilters((prev) => ({
      ...prev,
      minPrice,
      maxPrice,
      page: 1,
    }));
  };

  const handleResetFilters = () => {
    setKeywordInput('');
    setPriceError('');
    setFilters({ ...DEFAULT_FILTERS });
  };

  const handleSearch = (e) => {
    e.preventDefault();
    setViewMode('storefront');
    setFilters((prev) => ({
      ...prev,
      keyword: keywordInput.trim(),
      page: 1,
    }));
  };

  const handleExploreFlashSale = () => {
    setViewMode('storefront');
    setFilters((prev) => ({
      ...prev,
      sort: 'discount',
      page: 1,
    }));
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    if (!user) {
      try {
        const savedFav = localStorage.getItem('nt_favorites');
        setFavorites(savedFav ? JSON.parse(savedFav) : []);
      } catch {
        setFavorites([]);
      }
      return;
    }

    favoritesApi
      .list()
      .then((res) => {
        setFavorites(res?.data?.data || []);
      })
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    refreshServerCart();
  }, [refreshServerCart]);

  useEffect(() => {
    if (!user) {
      localStorage.setItem('nt_cart', JSON.stringify(cartItems));
    }
  }, [cartItems, user]);

  const showNotice = (msg, type = 'info') => {
    setNoticeMsg(msg);
    setNoticeType(type);
    setTimeout(() => {
      setNoticeMsg((prev) => (prev === msg ? '' : prev));
    }, 3200);
  };

  const favoriteIds = useMemo(() => new Set(favorites.map((f) => f.id)), [favorites]);
  const compareIds = useMemo(() => compareList.map((c) => c.id), [compareList]);

  const handleToggleFavorite = async (product) => {
    if (!product?.id) return;
    if (user) {
      try {
        const res = await favoritesApi.toggle(product.id);
        const nextItems = res?.data?.data?.items;
        if (Array.isArray(nextItems)) {
          setFavorites(nextItems);
        }
        showNotice(res?.data?.message || 'Đã cập nhật danh sách yêu thích.');
      } catch (err) {
        showNotice(err.response?.data?.message || 'Không thể cập nhật yêu thích.');
      }
      return;
    }

    setFavorites((prev) => {
      const exists = prev.some((item) => item.id === product.id);
      const next = exists ? prev.filter((item) => item.id !== product.id) : [product, ...prev];
      localStorage.setItem('nt_favorites', JSON.stringify(next));
      showNotice(exists ? 'Đã bỏ khỏi danh sách yêu thích.' : 'Đã thêm vào danh sách yêu thích.');
      return next;
    });
  };

  const handleRemoveFavorite = async (productId) => {
    if (user) {
      try {
        const res = await favoritesApi.remove(productId);
        const nextItems = res?.data?.data?.items;
        if (Array.isArray(nextItems)) {
          setFavorites(nextItems);
        }
      } catch (err) {
        showNotice(err.response?.data?.message || 'Không thể xóa khỏi yêu thích.');
      }
      return;
    }

    setFavorites((prev) => {
      const next = prev.filter((item) => item.id !== productId);
      localStorage.setItem('nt_favorites', JSON.stringify(next));
      return next;
    });
  };

  const handleToggleCompare = (product) => {
    if (!product?.id) return;
    setCompareList((prev) => {
      const exists = prev.some((item) => item.id === product.id);
      if (exists) {
        return prev.filter((item) => item.id !== product.id);
      }
      if (prev.length >= 3) {
        showNotice('Chỉ được so sánh tối đa 3 mẫu laptop cùng lúc. Vui lòng bỏ bớt 1 mẫu.');
        return prev;
      }
      return [...prev, product];
    });
  };

  const handleOpenDetail = async (productId) => {
    try {
      const res = await catalogApi.getProductDetail(productId);
      setDetailProduct(res.data.data);
    } catch (err) {
      showNotice(err.response?.data?.message || 'Không thể tải chi tiết sản phẩm');
    }
  };

  const addVariantToCart = async (product, variant, requestedQty = 1, openCartAfterAdd = false) => {
    if (Number(product?.status) === 0) {
      showNotice('Sản phẩm đã ngừng kinh doanh, không thể đặt mua.', 'error');
      return false;
    }

    let targetProduct = product;
    let chosenVariant = variant || product.variants?.find((v) => Number(v.status) !== 0 && Number(v.stock_quantity) > 0) || product.variants?.[0];

    if (!chosenVariant) {
      try {
        const detailRes = await catalogApi.getProductDetail(product.id);
        targetProduct = detailRes?.data?.data || product;
        chosenVariant =
          targetProduct.variants?.find((v) => Number(v.status) !== 0 && Number(v.stock_quantity) > 0) ||
          targetProduct.variants?.[0];
      } catch (err) {
        showNotice(err.response?.data?.message || (err.request ? 'Không thể kết nối để kiểm tra tồn kho. Vui lòng thử lại.' : 'Không thể kiểm tra cấu hình tồn kho sản phẩm.'), 'error');
        return false;
      }
    }

    if (!chosenVariant) {
      showNotice('Sản phẩm hiện chưa có phiên bản cấu hình khả dụng.', 'error');
      return false;
    }
    if (Number(chosenVariant.status) === 0) {
      showNotice('Phiên bản cấu hình này đã ngừng kinh doanh.', 'error');
      return false;
    }

    const maxStock = Number(chosenVariant.stock_quantity || 0);
    if (maxStock <= 0) {
      showNotice('Sản phẩm hoặc phiên bản đang hết hàng.', 'error');
      return false;
    }

    const qtyToAdd = Math.max(1, Math.floor(Number(requestedQty) || 1));
    if (qtyToAdd > maxStock) {
      showNotice(`Chỉ còn ${maxStock} sản phẩm trong kho, không thể thêm ${qtyToAdd}.`, 'error');
      return false;
    }

    if (user) {
      try {
        const res = await cartApi.addItem({ variantId: chosenVariant.id, quantity: qtyToAdd });
        if (Array.isArray(res?.data?.data?.items)) {
          setCartItems(res.data.data.items);
        }
        setCartLoadError('');
        showNotice(`Đã thêm ${qtyToAdd} × ${targetProduct.name} vào giỏ hàng.`, 'success');
        if (openCartAfterAdd) setViewMode('cart');
        return true;
      } catch (err) {
        showNotice(err.response?.data?.message || (err.request ? 'Không thể kết nối để thêm vào giỏ hàng. Vui lòng thử lại.' : 'Không thể thêm vào giỏ hàng.'), 'error');
        return false;
      }
    }

    const variantId = chosenVariant.id;
    const price = Number(chosenVariant.price || targetProduct.effective_price || targetProduct.base_price);
    const specText = `${chosenVariant.cpu} / ${chosenVariant.ram} / ${chosenVariant.ssd}${
      chosenVariant.color ? ` (${chosenVariant.color})` : ''
    }`;
    const existingItem = cartItems.find((item) => item.variantId === variantId);
    if (existingItem && existingItem.quantity + qtyToAdd > maxStock) {
      const remaining = Math.max(0, maxStock - existingItem.quantity);
      showNotice(`Chỉ có thể thêm tối đa ${remaining} sản phẩm nữa; tồn kho hiện tại là ${maxStock}.`, 'error');
      return false;
    }

    setCartItems((prev) => {
      const existing = prev.find((i) => i.variantId === variantId);
      if (existing) {
        return prev.map((i) => (i.variantId === variantId ? { ...i, quantity: existing.quantity + qtyToAdd, maxStock } : i));
      }
      return [
        ...prev,
        {
          variantId,
          productId: targetProduct.id,
          productName: targetProduct.name,
          thumbnailUrl: targetProduct.thumbnail_url || targetProduct.thumbnailUrl || null,
          specText,
          price,
          quantity: qtyToAdd,
          maxStock,
        },
      ];
    });
    showNotice(`Đã thêm ${qtyToAdd} × ${targetProduct.name} vào giỏ hàng.`, 'success');
    if (openCartAfterAdd) setViewMode('cart');
    return true;
  };

  const handleUpdateQty = async (variantId, nextQty) => {
    if (user) {
      try {
        const res =
          nextQty <= 0
            ? await cartApi.removeItem(variantId)
            : await cartApi.updateItem(variantId, nextQty);
        if (Array.isArray(res?.data?.data?.items)) {
          setCartItems(res.data.data.items);
        }
        setCartLoadError('');
      } catch (err) {
        showNotice(err.response?.data?.message || 'Không thể cập nhật số lượng.');
      }
      return;
    }

    if (nextQty <= 0) {
      setCartItems((prev) => prev.filter((i) => i.variantId !== variantId));
      return;
    }
    setCartItems((prev) =>
      prev.map((i) => {
        if (i.variantId !== variantId) return i;
        const maxStock = Number(i.maxStock || 0);
        const clamped = maxStock > 0 ? Math.min(nextQty, maxStock) : nextQty;
        return { ...i, quantity: clamped };
      })
    );
  };

  const handleRemoveCartItem = async (variantId) => {
    if (user) {
      try {
        const res = await cartApi.removeItem(variantId);
        if (Array.isArray(res?.data?.data?.items)) {
          setCartItems(res.data.data.items);
        }
        setCartLoadError('');
      } catch (err) {
        showNotice(err.response?.data?.message || 'Không thể xóa sản phẩm khỏi giỏ.');
      }
      return;
    }
    setCartItems((prev) => prev.filter((i) => i.variantId !== variantId));
  };

  const handleClearCart = async () => {
    if (user) {
      try {
        await cartApi.clear();
      } catch (err) {
        showNotice(err.response?.data?.message || 'Không thể xoá toàn bộ giỏ hàng. Vui lòng thử lại.');
        return false;
      }
    } else {
      localStorage.removeItem('nt_cart');
    }
    setCartItems([]);
    return true;
  };

  const handleLoginSuccess = ({ token, user: loggedUser, rememberMe = true }) => {
    localStorage.removeItem('nt_token');
    localStorage.removeItem('nt_user');
    sessionStorage.removeItem('nt_token');
    sessionStorage.removeItem('nt_user');

    const storage = rememberMe ? localStorage : sessionStorage;
    storage.setItem('nt_token', token);
    storage.setItem('nt_user', JSON.stringify(loggedUser));

    setUser(loggedUser);
    if (loggedUser?.role === 'ADMIN') {
      setViewMode('admin');
    } else {
      setViewMode('storefront');
    }
  };

  const handleProfileUpdated = (updatedUser) => {
    setUser(updatedUser);
    const storage = localStorage.getItem('nt_token') ? localStorage : sessionStorage;
    storage.setItem('nt_user', JSON.stringify(updatedUser));
  };

  const handleLogout = () => {
    authApi.logout().catch(() => {});
    localStorage.removeItem('nt_token');
    localStorage.removeItem('nt_user');
    sessionStorage.removeItem('nt_token');
    sessionStorage.removeItem('nt_user');
    setUser(null);
    setViewMode('storefront');
  };

  const hasActiveFilter = useMemo(() => {
    return Boolean(
      filters.keyword ||
        filters.brand ||
        filters.categoryId ||
        filters.usageType ||
        filters.minPrice !== '' ||
        filters.maxPrice !== '' ||
        filters.cpu ||
        filters.ram ||
        filters.ssd ||
        filters.vga ||
        filters.screen
    );
  }, [filters]);

  const activeChips = useMemo(() => {
    const chips = [];
    if (filters.keyword) chips.push({ key: 'keyword', label: `Từ khóa: "${filters.keyword}"` });
    if (filters.brand) chips.push({ key: 'brand', label: `Hãng: ${filters.brand}` });
    if (filters.usageType) chips.push({ key: 'usageType', label: `Nhu cầu: ${filters.usageType}` });
    if (filters.categoryId) {
      const cat = categories.find((c) => String(c.id) === String(filters.categoryId));
      chips.push({ key: 'categoryId', label: `Danh mục: ${cat?.name || filters.categoryId}` });
    }
    if (filters.minPrice !== '' || filters.maxPrice !== '') {
      const minText = filters.minPrice !== '' ? formatVND(filters.minPrice) : '0 ₫';
      const maxText = filters.maxPrice !== '' ? formatVND(filters.maxPrice) : 'Không giới hạn';
      chips.push({ key: 'priceRange', label: `Giá: ${minText} - ${maxText}` });
    }
    if (filters.cpu) chips.push({ key: 'cpu', label: `CPU: ${filters.cpu}` });
    if (filters.ram) chips.push({ key: 'ram', label: `RAM: ${filters.ram}` });
    if (filters.ssd) chips.push({ key: 'ssd', label: `SSD: ${filters.ssd}` });
    if (filters.vga) chips.push({ key: 'vga', label: `VGA: ${filters.vga}` });
    if (filters.screen) chips.push({ key: 'screen', label: `Màn hình: ${filters.screen}` });
    return chips;
  }, [filters, categories]);

  const cartCount = cartItems.reduce((sum, i) => sum + i.quantity, 0);
  const featuredShowcase = (showcase?.featured?.length ? showcase.featured : showcase?.bestsellers || []).filter(
    (p) => Number(p.status) !== 0
  );

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Navbar
        keyword={keywordInput}
        setKeyword={setKeywordInput}
        onSearch={handleSearch}
        onSelectProduct={handleOpenDetail}
        cartCount={cartCount}
        onOpenCart={() => {
          setCartOpen(false);
          setViewMode('cart');
        }}
        favoritesCount={favorites.length}
        onOpenFavorites={() => setFavoritesOpen(true)}
        user={user}
        onOpenAuth={() => setAuthOpen(true)}
        onManageAccount={() => setAccountOpen(true)}
        onLogout={handleLogout}
        viewMode={viewMode}
        setViewMode={setViewMode}
        selectedBrand={filters.brand}
        setSelectedBrand={(brand) => {
          setViewMode('storefront');
          updateFilter('brand', brand);
        }}
        brands={(filterOptions?.brands || []).map((b) => b.name)}
      />

      <main className="flex-1">
        {viewMode === 'cart' && (
          <CartView
            cartItems={cartItems}
            loading={cartLoading}
            error={cartLoadError}
            onRetry={refreshServerCart}
            onUpdateQty={handleUpdateQty}
            onRemoveItem={handleRemoveCartItem}
            onClearCart={() => {
              if (window.confirm('Bạn có chắc chắn muốn xoá toàn bộ giỏ hàng không?')) handleClearCart();
            }}
            onContinueShopping={() => setViewMode('storefront')}
            onCheckout={() => setCartOpen(true)}
            onViewPromotion={(item) => handleOpenDetail(item.productId)}
          />
        )}
        {viewMode === 'orders' && (
          <OrderTrackingView user={user} onOpenAuth={() => setAuthOpen(true)} />
        )}
        {viewMode === 'warranty' && <WarrantyLookupView />}
        {viewMode === 'admin' && <AdminDashboardView user={user} />}

        {viewMode === 'storefront' && (
          <div className="max-w-7xl mx-auto px-4 py-6 space-y-8">
            <FlashSaleBanner
              banners={promotions.banners}
              flashSale={promotions.flashSale}
              selectedUsage={filters.usageType}
              onSelectUsage={(usage) => updateFilter('usageType', usage)}
              onExploreFlashSale={handleExploreFlashSale}
            />

            {!hasActiveFilter && featuredShowcase.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-lg sm:text-xl font-bold text-slate-900">
                      Laptop nổi bật &amp; Bán chạy
                    </h2>
                    <p className="text-xs text-slate-500">
                      Cấu hình được khách hàng lựa chọn nhiều nhất tại NamThanh Store
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => updateFilter('sort', 'bestseller')}
                    className="text-xs font-semibold text-blue-600 hover:underline"
                  >
                    Xem bán chạy nhất →
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {featuredShowcase.slice(0, 4).map((p) => (
                    <ProductCard
                      key={`featured-${p.id}`}
                      product={p}
                      onSelectProduct={handleOpenDetail}
                      onQuickAdd={(prod) => addVariantToCart(prod)}
                      isFavorite={favoriteIds.has(p.id)}
                      onToggleFavorite={handleToggleFavorite}
                      isCompared={compareIds.includes(p.id)}
                      onToggleCompare={handleToggleCompare}
                    />
                  ))}
                </div>
              </section>
            )}

            <section ref={catalogSectionRef} className="flex flex-col lg:flex-row gap-6 items-start">
              <ProductFilters
                filters={filters}
                filterOptions={filterOptions}
                categories={categories}
                onChangeFilter={updateFilter}
                onApplyPriceRange={handleApplyPriceRange}
                onResetFilters={handleResetFilters}
                priceError={priceError}
              />

              <div className="flex-1 w-full space-y-4">
                <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base sm:text-lg font-bold text-slate-900">
                      {hasActiveFilter ? 'Kết quả tìm kiếm & lọc' : 'Tất cả Laptop chính hãng'}{' '}
                      <span className="text-slate-400 text-sm font-medium tabular-nums">({meta.total})</span>
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <label className="text-xs text-slate-600 font-medium">Sắp xếp:</label>
                    <select
                      value={filters.sort}
                      onChange={(e) => updateFilter('sort', e.target.value)}
                      className="border border-slate-300 rounded-lg px-2.5 py-1.5 text-xs sm:text-sm bg-white"
                    >
                      <option value="featured">Nổi bật nhất</option>
                      <option value="bestseller">Bán chạy nhất</option>
                      <option value="discount">Giảm giá nhiều nhất</option>
                      <option value="price_asc">Giá tăng dần</option>
                      <option value="price_desc">Giá giảm dần</option>
                      <option value="newest">Mới nhất</option>
                    </select>

                    <select
                      value={filters.limit}
                      onChange={(e) => updateFilter('limit', Number(e.target.value))}
                      className="border border-slate-300 rounded-lg px-2 py-1.5 text-xs sm:text-sm bg-white tabular-nums"
                      title="Số sản phẩm mỗi trang"
                    >
                      <option value={8}>8 / trang</option>
                      <option value={12}>12 / trang</option>
                      <option value={24}>24 / trang</option>
                    </select>
                  </div>
                </div>

                {activeChips.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    {activeChips.map((chip) => (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() => {
                          if (chip.key === 'priceRange') {
                            handleApplyPriceRange('', '');
                          } else {
                            if (chip.key === 'keyword') setKeywordInput('');
                            updateFilter(chip.key, '');
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-xs font-medium hover:bg-blue-100"
                      >
                        <span>{chip.label}</span>
                        <span className="font-bold">×</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="text-xs font-medium text-slate-500 hover:text-slate-900 underline ml-1"
                    >
                      Xóa tất cả
                    </button>
                  </div>
                )}

                {loading && (
                  <div className="bg-white rounded-xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                    Đang tìm kiếm và tải danh sách laptop...
                  </div>
                )}

                {!loading && errorMsg && (
                  <div
                    role="alert"
                    className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex flex-wrap items-center justify-between gap-2"
                  >
                    <span>{errorMsg}</span>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="px-3 py-1.5 rounded-lg bg-white border border-red-300 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      Đặt lại bộ lọc
                    </button>
                  </div>
                )}

                {!loading && !errorMsg && products.length === 0 && (
                  <div className="bg-white rounded-xl border border-slate-200 p-10 text-center space-y-3">
                    <div className="text-slate-600 text-sm font-medium">
                      Không tìm thấy laptop phù hợp với tiêu chí hiện tại.
                    </div>
                    <button
                      type="button"
                      onClick={handleResetFilters}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold"
                    >
                      Xóa bộ lọc &amp; Xem tất cả
                    </button>
                  </div>
                )}

                {!loading && !errorMsg && products.length > 0 && (
                  <>
                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                      {products.map((p) => (
                        <ProductCard
                          key={p.id}
                          product={p}
                          onSelectProduct={handleOpenDetail}
                          onQuickAdd={(prod) => addVariantToCart(prod)}
                          isFavorite={favoriteIds.has(p.id)}
                          onToggleFavorite={handleToggleFavorite}
                          isCompared={compareIds.includes(p.id)}
                          onToggleCompare={handleToggleCompare}
                        />
                      ))}
                    </div>

                    {meta.totalPages > 1 && (
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 bg-white rounded-xl border border-slate-200 px-4 py-3 text-xs sm:text-sm tabular-nums">
                        <div className="text-slate-600">
                          Trang <strong>{meta.page}</strong> / {meta.totalPages} ({meta.total} sản phẩm)
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={meta.page <= 1}
                            onClick={() => updateFilter('page', meta.page - 1)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-slate-50"
                          >
                            Trước
                          </button>
                          {Array.from({ length: meta.totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                            <button
                              key={pageNum}
                              type="button"
                              onClick={() => updateFilter('page', pageNum)}
                              className={`w-8 h-8 rounded-lg border text-xs font-semibold ${
                                pageNum === meta.page
                                  ? 'bg-blue-600 text-white border-blue-600'
                                  : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              {pageNum}
                            </button>
                          ))}
                          <button
                            type="button"
                            disabled={meta.page >= meta.totalPages}
                            onClick={() => updateFilter('page', meta.page + 1)}
                            className="px-3 py-1.5 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-slate-50"
                          >
                            Sau
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            </section>
          </div>
        )}
      </main>

      {noticeMsg && (
        <div
          role={noticeType === 'error' ? 'alert' : 'status'}
          className={`fixed top-20 right-4 z-50 max-w-[calc(100vw-2rem)] text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-xl shadow-lg border ${noticeType === 'success' ? 'bg-emerald-700 border-emerald-800' : noticeType === 'error' ? 'bg-red-700 border-red-800' : 'bg-slate-900 border-slate-700'}`}
        >
          {noticeMsg}
        </div>
      )}

      {viewMode === 'storefront' && compareList.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[95%] max-w-4xl bg-white border border-slate-300 shadow-2xl rounded-2xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-slate-800">
              So sánh ({compareList.length}/3):
            </span>
            {compareList.map((item) => (
              <span
                key={`cmp-pill-${item.id}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-xs font-medium text-blue-800"
              >
                <span className="max-w-[140px] truncate">{item.name}</span>
                <button
                  type="button"
                  onClick={() => handleToggleCompare(item)}
                  className="font-bold text-blue-600 hover:text-red-600"
                >
                  ×
                </button>
              </span>
            ))}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {compareList.length < 2 && (
              <span className="text-[11px] text-amber-700 font-medium">
                Chọn thêm ít nhất {2 - compareList.length} mẫu
              </span>
            )}
            <button
              type="button"
              onClick={() => setCompareList([])}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Xóa
            </button>
            <button
              type="button"
              disabled={compareList.length < 2}
              onClick={() => setCompareOpen(true)}
              className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-semibold transition"
            >
              So sánh ngay ({compareList.length})
            </button>
          </div>
        </div>
      )}

      <ProductDetailModal
        product={detailProduct}
        onClose={() => setDetailProduct(null)}
        onAddToCart={(prod, variant, qty) => addVariantToCart(prod, variant, qty)}
        onBuyNow={async (prod, variant, qty) => {
          const added = await addVariantToCart(prod, variant, qty, true);
          if (added) setDetailProduct(null);
        }}
        isFavorite={detailProduct ? favoriteIds.has(detailProduct.id) : false}
        onToggleFavorite={handleToggleFavorite}
        isCompared={detailProduct ? compareIds.includes(detailProduct.id) : false}
        onToggleCompare={handleToggleCompare}
      />

      <FavoritesModal
        isOpen={favoritesOpen}
        onClose={() => setFavoritesOpen(false)}
        favorites={favorites}
        user={user}
        onRemoveFavorite={handleRemoveFavorite}
        onOpenDetail={handleOpenDetail}
        onQuickAdd={(prod) => addVariantToCart(prod)}
        compareIds={compareIds}
        onToggleCompare={handleToggleCompare}
      />

      <CompareModal
        isOpen={compareOpen}
        onClose={() => setCompareOpen(false)}
        compareList={compareList}
        onRemoveCompare={(id) => setCompareList((prev) => prev.filter((item) => item.id !== id))}
        onClearCompare={() => {
          setCompareList([]);
          setCompareOpen(false);
        }}
        onOpenDetail={handleOpenDetail}
        onQuickAdd={(prod, variant) => addVariantToCart(prod, variant)}
      />

      <CartCheckoutModal
        isOpen={cartOpen}
        onClose={() => setCartOpen(false)}
        cartItems={cartItems}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveCartItem}
        onClearCart={handleClearCart}
        user={user}
      />

      <AuthModal
        isOpen={authOpen}
        onClose={() => setAuthOpen(false)}
        onLoginSuccess={handleLoginSuccess}
      />

      <AccountModal
        isOpen={accountOpen}
        user={user}
        onClose={() => setAccountOpen(false)}
        onProfileUpdated={handleProfileUpdated}
      />
    </div>
  );
}
