import React from 'react';
import { formatVND } from '../utils/format';

const DEFAULT_BRANDS = ['Tất cả', 'Asus', 'Lenovo', 'Dell', 'MSI', 'Apple', 'HP'];

export default function Navbar({
  keyword,
  setKeyword,
  onSearch,
  cartCount,
  onOpenCart,
  favoritesCount = 0,
  onOpenFavorites,
  user,
  onOpenAuth,
  onLogout,
  viewMode,
  setViewMode,
  selectedBrand,
  setSelectedBrand,
  brands = [],
}) {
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

        <form onSubmit={onSearch} className="flex-1 max-w-xl flex items-center bg-slate-800/90 border border-slate-700 rounded-lg overflow-hidden">
          <input
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Tìm tên Laptop (e.g. Asus TUF, Legion 5, Dell, MacBook)..."
            className="w-full bg-transparent px-3 py-2 text-sm text-white placeholder-slate-400 focus:outline-none"
          />
          <button
            type="submit"
            className="bg-blue-600 hover:bg-blue-700 px-4 py-2 text-sm font-medium shrink-0"
          >
            Tìm kiếm
          </button>
        </form>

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
            <div className="flex items-center gap-2">
              <div
                className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs flex items-center gap-1.5"
                title={user.email}
              >
                <span className="font-medium max-w-[120px] truncate">{user.fullName}</span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                    user.role === 'ADMIN'
                      ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40'
                      : 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                  }`}
                >
                  {user.role === 'ADMIN' ? 'Admin' : 'Khách hàng'}
                </span>
              </div>
              <button
                type="button"
                onClick={onLogout}
                className="px-3 py-2 rounded-lg text-xs sm:text-sm bg-slate-800 hover:bg-red-700 transition"
              >
                Đăng xuất
              </button>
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
