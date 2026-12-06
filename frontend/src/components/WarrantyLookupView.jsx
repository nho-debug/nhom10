import React, { useState } from 'react';
import { warrantyApi } from '../services/shopApi';
import { formatDateVN } from '../utils/format';

const PHONE_REGEX = /^(0|\+84)[0-9]{9,10}$/;
const SERIAL_REGEX = /^[A-Za-z0-9][A-Za-z0-9-_]{3,49}$/;

const STATUS_META = {
  ACTIVE: {
    label: 'Còn hạn bảo hành',
    className: 'bg-emerald-100 text-emerald-700 border-emerald-200',
  },
  EXPIRED: {
    label: 'Hết hạn bảo hành',
    className: 'bg-red-100 text-red-700 border-red-200',
  },
  IN_SERVICE: {
    label: 'Đang xử lý bảo hành',
    className: 'bg-amber-100 text-amber-700 border-amber-200',
  },
  VOID: {
    label: 'Đã vô hiệu hóa',
    className: 'bg-red-100 text-red-700 border-red-200',
  },
};

function validateClientInput(raw) {
  const trimmed = String(raw || '').trim();
  if (!trimmed) {
    return 'Vui lòng nhập mã Serial/IMEI hoặc số điện thoại.';
  }

  const compactPhone = trimmed.replace(/[\s.-]+/g, '');
  const looksLikePhone = /^(\+84|0)[0-9\s.-]*$/.test(trimmed) && !/[A-Za-z]/.test(trimmed.replace(/^\+84/, ''));

  if (looksLikePhone) {
    if (!PHONE_REGEX.test(compactPhone)) {
      return 'Số điện thoại không đúng định dạng (cần 10-11 chữ số bắt đầu bằng 0 hoặc +84).';
    }
    return '';
  }

  if (!SERIAL_REGEX.test(trimmed)) {
    return 'Mã Serial/IMEI sai định dạng (4-50 ký tự, chỉ gồm chữ, số, dấu "-" hoặc "_").';
  }
  return '';
}

export default function WarrantyLookupView() {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [loading, setLoading] = useState(false);

  const runLookup = async (rawValue) => {
    const validationError = validateClientInput(rawValue);
    setErrorMsg('');
    setResults([]);

    if (validationError) {
      setErrorMsg(validationError);
      setHasSearched(false);
      return;
    }

    setLoading(true);
    setHasSearched(true);
    try {
      const res = await warrantyApi.lookup(String(rawValue).trim());
      const rows = res?.data?.data || [];
      setResults(rows);
      if (rows.length === 0) {
        setErrorMsg(`Không tìm thấy bản ghi bảo hành nào cho "${String(rawValue).trim()}".`);
      }
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Không tìm thấy thông tin bảo hành phù hợp.');
    } finally {
      setLoading(false);
    }
  };

  const handleLookup = async (e) => {
    e.preventDefault();
    await runLookup(query);
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8">
      <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Tra cứu bảo hành Laptop NamThanh</h1>
          <p className="text-sm text-slate-500 mt-1">
            Nhập mã Serial/IMEI (VD: <span className="font-mono font-semibold">SN-ASUS9981</span>) hoặc số điện thoại mua hàng để kiểm tra thời hạn và tình trạng bảo hành.
          </p>
        </div>

        <form onSubmit={handleLookup} noValidate className="space-y-2">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setErrorMsg('');
              }}
              placeholder="Nhập mã Serial/IMEI hoặc SĐT..."
              className={`flex-1 border rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 ${
                errorMsg
                  ? 'border-red-500 focus:ring-red-200 bg-red-50/30'
                  : 'border-slate-300 focus:ring-blue-200 focus:border-blue-500'
              }`}
            />
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-sm font-semibold transition shrink-0"
            >
              {loading ? 'Đang tra cứu...' : 'Tra cứu bảo hành'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>Gợi ý tra nhanh:</span>
            {['SN-ASUS9981', 'SN-LEGION2026', '0987654321'].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setQuery(sample);
                  runLookup(sample);
                }}
                className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-mono"
              >
                {sample}
              </button>
            ))}
          </div>
        </form>

        {errorMsg && (
          <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm font-medium">
            {errorMsg}
          </div>
        )}

        {!loading && !errorMsg && hasSearched && results.length === 0 && (
          <div className="p-6 rounded-xl bg-slate-50 border border-slate-200 text-center text-sm text-slate-500">
            Không có bản ghi bảo hành phù hợp.
          </div>
        )}

        {results.length > 0 && (
          <div className="overflow-x-auto border border-slate-200 rounded-xl">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-slate-100 text-left text-slate-700">
                  <th className="p-3 border-b font-semibold">Serial / IMEI</th>
                  <th className="p-3 border-b font-semibold">Tên máy</th>
                  <th className="p-3 border-b font-semibold">Ngày bắt đầu</th>
                  <th className="p-3 border-b font-semibold">Ngày hết hạn</th>
                  <th className="p-3 border-b font-semibold">Trạng thái</th>
                  <th className="p-3 border-b font-semibold">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {results.map((w) => {
                  const statusMeta = STATUS_META[w.status] || {
                    label: w.status,
                    className: 'bg-slate-100 text-slate-700 border-slate-200',
                  };
                  return (
                    <tr key={w.id} className="hover:bg-slate-50">
                      <td className="p-3 font-mono font-semibold text-slate-900">{w.serial_number}</td>
                      <td className="p-3">
                        <div className="font-semibold text-slate-900">{w.product_name}</div>
                        {w.variant_spec && <div className="text-xs text-slate-500">{w.variant_spec}</div>}
                      </td>
                      <td className="p-3 tabular-nums">{formatDateVN(w.start_date)}</td>
                      <td className="p-3 tabular-nums font-medium">{formatDateVN(w.end_date)}</td>
                      <td className="p-3">
                        <span
                          className={`inline-block px-2.5 py-1 rounded-full border text-xs font-semibold ${statusMeta.className}`}
                        >
                          {statusMeta.label}
                        </span>
                      </td>
                      <td className="p-3 text-xs text-slate-600">{w.note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
