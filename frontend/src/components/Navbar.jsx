import React, { useEffect, useRef, useState } from 'react';
import { catalogApi } from '../services/shopApi';
import { formatVND } from '../utils/format';

const DEFAULT_BRANDS = ['Tất cả', 'Asus', 'Lenovo', 'Dell', 'MSI', 'Apple', 'HP'];
const SEARCH_DEBOUNCE_MS = 300;
const SEARCH_SUGGESTION_LIMIT = 8;

export default function Navbar({
  keyword,
  setKeyword,
  onSearch,
  onSelectProduct,
  cartCount,
  onOpenCart,
  favoritesCount = 0,
  onOpenFavorites,
  user,
  onOpenAuth,
  onManageAccount,
  onLogout,
  viewMode,
  setViewMode,
  selectedBrand,
  setSelectedBrand,
  brands = [],
}) {
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState('');
  const searchContainerRef = useRef(null);
  const searchRequestIdRef = useRef(0);

  const trimmedKeyword = String(keyword || '').trim();

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (!trimmedKeyword) {
      searchRequestIdRef.current += 1;
      setSuggestions([]);
      setSearchLoading(false);
      setSearchError('');
      setDropdownOpen(false);
      return;
    }

    const requestId = ++searchRequestIdRef.current;
    let cancelled = false;
    setSearchLoading(true);
    setSearchError('');

    const timer = setTimeout(async () => {
      try {
        const res = await catalogApi.getProducts({
          keyword: trimmedKeyword,
          limit: SEARCH_SUGGESTION_LIMIT,
        });
        if (cancelled || requestId !== searchRequestIdRef.current) return;
        const items = (res.data?.data || []).filter((item) => Number(item?.status) !== 0);
        setSuggestions(items);
      } catch {
        if (cancelled || requestId !== searchRequestIdRef.current) return;
        setSuggestions([]);
        setSearchError('Không thể tải gợi ý tìm kiếm. Vui lòng thử lại.');
      } finally {
        if (!cancelled && requestId === searchRequestIdRef.current) {
          setSearchLoading(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedKeyword]);

  const handleFormSubmit = (e) => {
    setDropdownOpen(false);
    onSearch(e);
  };

  const handleSelectSuggestion = (product) => {
    setDropdownOpen(false);
    if (onSelectProduct) {
      onSelectProduct(product.id);
    }
  };
  const brandPills = ['Tất cả'];
  const seenBrands = new Set(['tất cả']);
  for (const b of [...DEFAULT_BRANDS.slice(1), ...brands]) {
    const clean = String(b || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seenBrands.has(key)) {
      seenBrands.add(key);
      brandPills.push(clean);
    }
  }
  return (
    <header className="bg-[#0B132B] text-white sticky top-0 z-30 shadow">
      <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setViewMode('storefront')}
          className="text-left flex items-center gap-2"
        >
          <span className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-blue-600 font-bold text-sm">
            NT
          </span>
          <div>
            <div className="font-bold tracking-wide text-sm sm:text-base">NAMTHANH</div>
            <div className="text-[11px] text-sky-400 font-semibold">LAPTOP STORE</div>
          </div>
        </button>

        <div ref={searchContainerRef} className="relative flex-1 max-w-xl">
          <form
            onSubmit={handleFormSubmit}
            className="flex items-center bg-slate-800/90 border border-slate-700 rounded-lg overflow-hidden"
          >
            <input
              type="text"
              value={keyword}
              onChange={(e) => {
                const nextVal = e.target.value;
                setKeyword(nextVal);
                setDropdownOpen(Boolean(nextVal.trim()));
              }}
              onFocus={() => {
                if (trimmedKeyword) setDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setDropdownOpen(false);
                }
              }}
              placeholder="Tìm tên Laptop (e.g. Asus TUF, Legion 5, Dell, MacBook)..."
              aria-label="Tìm kiếm laptop"
              aria-expanded={dropdownOpen && Boolean(trimmedKeyword)}
              aria-autocomplete="list"
              className="w-full bg-transparent px-3 py-2 text-sm text-white placeholder-slate-400 focus:outline-none"
            />
            <button
              type="submit"
              className="bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium shrink-0"
            >
              Tìm kiếm
            </button>
          </form>

          {dropdownOpen && trimmedKeyword && (
            <div
              role="listbox"
              aria-label="Gợi ý sản phẩm"
              className="absolute left-0 right-0 top-full z-50 mt-1.5 rounded-xl border border-slate-200 bg-white text-slate-900 shadow-xl overflow-hidden"
            >
              {searchLoading ? (
                <div className="px-4 py-3 text-sm text-slate-500">Đang tìm kiếm...</div>
              ) : searchError ? (
                <div className="px-4 py-3 text-sm text-red-600">{searchError}</div>
              ) : suggestions.length === 0 ? (
                <div className="px-4 py-3 text-sm text-slate-500">
                  Không tìm thấy sản phẩm phù hợp với &ldquo;{trimmedKeyword}&rdquo;.
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                  {suggestions.map((product) => {
                    const price = Number(product.effective_price || product.base_price || 0);
                    const stock = Number(product.total_stock ?? 0);
                    const isOutOfStock = stock <= 0;
                    const specSummary =
                      product.main_spec || product.brand || 'Cấu hình chính hãng NamThanh';

                    return (
                      <button
                        key={product.id}
                        type="button"
                        role="option"
                        onClick={() => handleSelectSuggestion(product)}
                        className="w-full px-3 py-2.5 flex items-center gap-3 text-left hover:bg-slate-50 transition"
                      >
                        <img
                          src={
                            product.thumbnail_url ||
                            'https://placehold.co/120x90?text=NamThanh+Laptop'
                          }
                          alt={product.name}
                          className="w-12 h-12 rounded-lg bg-slate-50 border border-slate-200 object-contain shrink-0 p-1"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-slate-900 truncate">
                            {product.name}
                          </div>
                          <div className="text-xs text-slate-500 truncate mt-0.5">
                            {specSummary}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold text-blue-600 tabular-nums whitespace-nowrap">
                            {price > 0 ? formatVND(price) : 'Liên hệ'}
                          </div>
                          {isOutOfStock && (
                            <div className="text-[11px] font-semibold text-red-600">Hết hàng</div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'orders' ? 'storefront' : 'orders')}
            className={`px-3 py-2 rounded-lg text-xs sm:text-sm border transition ${
              viewMode === 'orders'
                ? 'bg-blue-600 border-blue-500 text-white font-semibold'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700'
            }`}
          >
            Đơn hàng
          </button>

          <button
            type="button"
            onClick={() => setViewMode(viewMode === 'warranty' ? 'storefront' : 'warranty')}
            className={`px-3 py-2 rounded-lg text-xs sm:text-sm border transition ${
              viewMode === 'warranty'
                ? 'bg-blue-600 border-blue-500 text-white font-semibold'
                : 'bg-slate-800 hover:bg-slate-700 border-slate-700'
            }`}
          >
            Tra cứu BH
          </button>

          {user?.role === 'ADMIN' && (
            <button
              type="button"
              onClick={() => setViewMode(viewMode === 'admin' ? 'storefront' : 'admin')}
              className="px-3 py-2 rounded-lg text-xs sm:text-sm bg-amber-600 hover:bg-amber-700 font-medium"
            >
              {viewMode === 'admin' ? 'Về Storefront' : 'Admin'}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenFavorites}
            className="px-3 py-2 rounded-lg text-xs sm:text-sm bg-slate-800 hover:bg-slate-700 border border-slate-700 font-medium tabular-nums"
          >
            ♥ Yêu thích ({favoritesCount})
          </button>

          <button
            type="button"
            onClick={onOpenCart}
            className="px-3 py-2 rounded-lg text-xs sm:text-sm bg-blue-950 hover:bg-blue-900 border border-blue-700 font-medium tabular-nums"
          >
            Giỏ hàng ({cartCount})
          </button>

          {user ? (
            <div className="relative flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((open) => !open)}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs flex items-center gap-2 hover:bg-slate-700"
                title={`Quản lý tài khoản ${user.email}`}
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold">
                  {(user.fullName || user.email || '?').trim().charAt(0).toUpperCase()}
                </span>
                <span className="text-left">
                  <span className="block font-medium max-w-[120px] truncate">{user.fullName}</span>
                  <span className={`block text-[10px] font-bold ${user.role === 'ADMIN' ? 'text-amber-300' : 'text-sky-300'}`}>
                    {user.role === 'ADMIN' ? 'Admin' : 'Khách hàng'}
                  </span>
                </span>
                <span aria-hidden="true">▾</span>
              </button>
              {accountMenuOpen && (
                <>
                  <button type="button" aria-label="Đóng menu tài khoản" className="fixed inset-0 z-40 cursor-default" onClick={() => setAccountMenuOpen(false)} />
                  <div role="menu" className="absolute right-0 top-full z-50 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 text-slate-800 shadow-xl">
                    <div className="border-b border-slate-100 px-3 py-2">
                      <p className="truncate text-xs font-semibold">{user.fullName}</p>
                      <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                    </div>
                    <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); onManageAccount(); }} className="mt-1 w-full rounded-lg px-3 py-2 text-left text-sm hover:bg-slate-100">
                      Hồ sơ &amp; đổi mật khẩu
                    </button>
                    <button type="button" role="menuitem" onClick={() => { setAccountMenuOpen(false); onLogout(); }} className="w-full rounded-lg px-3 py-2 text-left text-sm text-red-700 hover:bg-red-50">
                      Đăng xuất
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3 py-2 rounded-lg text-xs sm:text-sm bg-slate-800 hover:bg-slate-700 font-medium"
            >
              Đăng nhập
            </button>
          )}
        </div>
      </div>

      {viewMode === 'storefront' && (
        <div className="bg-slate-900 border-t border-slate-800">
          <div className="max-w-7xl mx-auto px-4 py-2 flex items-center gap-2 overflow-x-auto text-xs sm:text-sm">
            <span className="text-slate-400 shrink-0">Danh mục hãng:</span>
            {brandPills.map((b) => {
              const isSelected = (b === 'Tất cả' && (!selectedBrand || selectedBrand === 'Tất cả')) || selectedBrand === b;
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => setSelectedBrand(b === 'Tất cả' ? '' : b)}
                  className={`px-3 py-1 rounded-full shrink-0 transition ${
                    isSelected
                      ? 'bg-blue-600 text-white font-medium'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {b}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
}
