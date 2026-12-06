import React from 'react';
import { formatVND } from '../utils/format';

export default function FavoritesModal({
  isOpen,
  onClose,
  favorites,
  user,
  onRemoveFavorite,
  onOpenDetail,
  onQuickAdd,
  compareIds,
  onToggleCompare,
}) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[88vh] overflow-y-auto p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Sản phẩm yêu thích <span className="text-slate-400 text-sm">({favorites.length})</span>
            </h2>
            {!user && (
              <p className="text-xs text-amber-700 mt-0.5">
                Đang lưu tạm trên trình duyệt — đăng nhập để đồng bộ vào tài khoản của bạn.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 text-sm font-semibold"
          >
            Đóng
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {favorites.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              Chưa có laptop nào trong danh sách yêu thích. Hãy nhấn biểu tượng trái tim để lưu mẫu yêu thích!
            </div>
          ) : (
            favorites.map((item) => {
              const price = Number(item.effective_price || item.base_price || 0);
              const stock = Number(item.total_stock ?? 0);
              const discontinued = Number(item.status) === 0;
              const blocked = discontinued || stock <= 0;
              const isCompared = compareIds.includes(item.id);

              return (
                <div
                  key={item.id}
                  className="border border-slate-200 rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src={item.thumbnail_url || 'https://placehold.co/160x120?text=NamThanh'}
                      alt={item.name}
                      className="w-20 h-16 object-contain bg-slate-50 rounded-lg border border-slate-100 p-1 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-blue-600 uppercase">{item.brand}</span>
                        {discontinued ? (
                          <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-semibold">
                            Ngừng kinh doanh
                          </span>
                        ) : stock <= 0 ? (
                          <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-semibold">
                            Hết hàng
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-semibold">
                            Còn {stock} máy
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenDetail(item.id);
                        }}
                        className="text-left font-semibold text-sm text-slate-900 hover:text-blue-600 line-clamp-1"
                      >
                        {item.name}
                      </button>
                      <div className="text-xs text-slate-500 line-clamp-1">
                        {item.main_spec || 'Cấu hình chính hãng NamThanh'}
                      </div>
                      <div className="text-sm font-bold text-red-600 tabular-nums mt-0.5">
                        {formatVND(price)}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleCompare(item)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium ${
                        isCompared
                          ? 'bg-blue-50 border-blue-400 text-blue-700'
                          : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {isCompared ? '✓ So sánh' : '+ So sánh'}
                    </button>
                    <button
                      type="button"
                      disabled={blocked}
                      onClick={() => onQuickAdd(item)}
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-medium"
                    >
                      + Giỏ
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemoveFavorite(item.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-medium"
                    >
                      Bỏ thích
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
