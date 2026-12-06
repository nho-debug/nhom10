import React, { useEffect, useState } from 'react';

const DEFAULT_BRANDS = ['Asus', 'Lenovo', 'Dell', 'MSI', 'Apple', 'HP'];
const DEFAULT_USAGES = ['Văn phòng', 'Gaming', 'Đồ họa', 'Mỏng nhẹ'];
const DEFAULT_CPUS = ['Intel Core i5', 'Intel Core i7', 'Core Ultra', 'AMD Ryzen 5', 'Apple M2'];
const DEFAULT_RAMS = ['8GB', '16GB', '32GB'];
const DEFAULT_SSDS = ['256GB', '512GB', '1TB'];
const DEFAULT_VGAS = ['Onboard', 'RTX 3050', 'RTX 4060', 'Apple GPU', 'Intel Arc'];
const DEFAULT_SCREENS = ['13.6 inch', '14 inch', '15.6 inch', '16 inch', '144Hz', '165Hz'];

const PRICE_PRESETS = [
  { label: 'Dưới 15 triệu', min: '', max: '15000000' },
  { label: '15 - 25 triệu', min: '15000000', max: '25000000' },
  { label: 'Trên 25 triệu', min: '25000000', max: '' },
];

function mergeOptions(dynamicList = [], fallbackList = []) {
  const seen = new Set();
  const result = [];
  for (const item of [...dynamicList, ...fallbackList]) {
    const clean = String(item || '').trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(clean);
    }
  }
  return result;
}

export default function ProductFilters({
  filters,
  filterOptions,
  categories,
  onChangeFilter,
  onApplyPriceRange,
  onResetFilters,
  priceError,
}) {
  const [minInput, setMinInput] = useState(filters.minPrice || '');
  const [maxInput, setMaxInput] = useState(filters.maxPrice || '');
  const [localPriceError, setLocalPriceError] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setMinInput(filters.minPrice || '');
    setMaxInput(filters.maxPrice || '');
    setLocalPriceError('');
  }, [filters.minPrice, filters.maxPrice]);

  const brands = mergeOptions(
    (filterOptions?.brands || []).map((b) => b.name),
    DEFAULT_BRANDS
  );
  const usages = mergeOptions(filterOptions?.usageTypes || [], DEFAULT_USAGES);
  const cpus = mergeOptions(filterOptions?.cpus || [], DEFAULT_CPUS);
  const rams = mergeOptions(filterOptions?.rams || [], DEFAULT_RAMS);
  const ssds = mergeOptions(filterOptions?.ssds || [], DEFAULT_SSDS);
  const vgas = mergeOptions(filterOptions?.vgas || [], DEFAULT_VGAS);
  const screens = mergeOptions(filterOptions?.screens || [], DEFAULT_SCREENS);

  const validateAndSubmitPrice = (e) => {
    e.preventDefault();
    const minStr = String(minInput).trim();
    const maxStr = String(maxInput).trim();

    if (minStr && (!Number.isFinite(Number(minStr)) || Number(minStr) < 0)) {
      setLocalPriceError('Giá tối thiểu phải là số không âm hợp lệ.');
      return;
    }
    if (maxStr && (!Number.isFinite(Number(maxStr)) || Number(maxStr) < 0)) {
      setLocalPriceError('Giá tối đa phải là số không âm hợp lệ.');
      return;
    }
    if (minStr && maxStr && Number(minStr) > Number(maxStr)) {
      setLocalPriceError('Giá tối thiểu không được lớn hơn giá tối đa.');
      return;
    }

    setLocalPriceError('');
    onApplyPriceRange(minStr, maxStr);
  };

  const activePriceError = localPriceError || priceError;

  const filterFormContent = (
    <div className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-200 pb-2.5">
        <h3 className="font-bold text-sm text-slate-900">Bộ lọc đa tiêu chí</h3>
        <button
          type="button"
          onClick={() => {
            setLocalPriceError('');
            onResetFilters();
          }}
          className="text-xs font-medium text-blue-600 hover:underline"
        >
          Xóa tất cả
        </button>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Danh mục</label>
        <select
          value={filters.categoryId}
          onChange={(e) => onChangeFilter('categoryId', e.target.value)}
          className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="">Tất cả danh mục</option>
          {(categories || []).map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.name} {c.product_count !== undefined ? `(${c.product_count})` : ''}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Nhu cầu sử dụng</label>
        <select
          value={filters.usageType}
          onChange={(e) => onChangeFilter('usageType', e.target.value)}
          className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="">Tất cả nhu cầu</option>
          {usages.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-xs font-semibold text-slate-700 mb-1">Thương hiệu</label>
        <select
          value={filters.brand}
          onChange={(e) => onChangeFilter('brand', e.target.value)}
          className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-200"
        >
          <option value="">Tất cả hãng</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>

      <form onSubmit={validateAndSubmitPrice} noValidate className="space-y-2">
        <label className="block text-xs font-semibold text-slate-700">Khoảng giá (VNĐ)</label>
        <div className="flex flex-wrap gap-1.5">
          {PRICE_PRESETS.map((preset) => {
            const isSelected =
              String(filters.minPrice || '') === preset.min && String(filters.maxPrice || '') === preset.max;
            return (
              <button
                key={preset.label}
                type="button"
                onClick={() => {
                  setMinInput(preset.min);
                  setMaxInput(preset.max);
                  setLocalPriceError('');
                  onApplyPriceRange(preset.min, preset.max);
                }}
                className={`px-2 py-1 rounded text-[11px] border transition ${
                  isSelected
                    ? 'bg-blue-600 text-white border-blue-600 font-medium'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:border-blue-400'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min="0"
            placeholder="Từ (đ)"
            value={minInput}
            onChange={(e) => {
              setMinInput(e.target.value);
              setLocalPriceError('');
            }}
            className={`w-full border rounded-lg px-2.5 py-1.5 text-xs tabular-nums ${
              activePriceError ? 'border-red-500 bg-red-50/40' : 'border-slate-300'
            }`}
          />
          <input
            type="number"
            min="0"
            placeholder="Đến (đ)"
            value={maxInput}
            onChange={(e) => {
              setMaxInput(e.target.value);
              setLocalPriceError('');
            }}
            className={`w-full border rounded-lg px-2.5 py-1.5 text-xs tabular-nums ${
              activePriceError ? 'border-red-500 bg-red-50/40' : 'border-slate-300'
            }`}
          />
        </div>

        {activePriceError && (
          <p role="alert" className="text-xs text-red-600 font-medium">
            {activePriceError}
          </p>
        )}

        <button
          type="submit"
          className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium transition"
        >
          Áp dụng khoảng giá
        </button>
      </form>

      <div className="grid grid-cols-1 gap-3 pt-1 border-t border-slate-100">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">CPU</label>
          <select
            value={filters.cpu}
            onChange={(e) => onChangeFilter('cpu', e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm bg-white"
          >
            <option value="">Tất cả CPU</option>
            {cpus.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">RAM</label>
          <select
            value={filters.ram}
            onChange={(e) => onChangeFilter('ram', e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm bg-white"
          >
            <option value="">Tất cả RAM</option>
            {rams.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Ổ cứng SSD</label>
          <select
            value={filters.ssd}
            onChange={(e) => onChangeFilter('ssd', e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm bg-white"
          >
            <option value="">Tất cả SSD</option>
            {ssds.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Card đồ họa (VGA)</label>
          <select
            value={filters.vga}
            onChange={(e) => onChangeFilter('vga', e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm bg-white"
          >
            <option value="">Tất cả VGA</option>
            {vgas.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">Màn hình</label>
          <select
            value={filters.screen}
            onChange={(e) => onChangeFilter('screen', e.target.value)}
            className="w-full border border-slate-300 rounded-lg px-2.5 py-2 text-xs sm:text-sm bg-white"
          >
            <option value="">Tất cả màn hình</option>
            {screens.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <div className="lg:hidden mb-3">
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="w-full py-2.5 px-4 rounded-xl bg-white border border-slate-300 text-sm font-semibold text-slate-800 flex items-center justify-between"
        >
          <span>Bộ lọc đa tiêu chí (CPU, RAM, SSD, VGA, Giá...)</span>
          <span className="text-blue-600 text-xs">{mobileOpen ? 'Thu gọn' : 'Mở bộ lọc'}</span>
        </button>
        {mobileOpen && (
          <div className="mt-2 bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
            {filterFormContent}
          </div>
        )}
      </div>

      <aside className="hidden lg:block w-[270px] shrink-0">
        <div className="bg-white rounded-xl border border-slate-200 p-4 sticky top-32">
          {filterFormContent}
        </div>
      </aside>
    </>
  );
}
