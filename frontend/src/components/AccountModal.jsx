import React, { useEffect, useState } from 'react';
import { authApi } from '../services/shopApi';

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100';

function responseMessage(error, fallback) {
  return error?.response?.data?.message || error?.message || fallback;
}

export default function AccountModal({ isOpen, user, onClose, onProfileUpdated }) {
  const [tab, setTab] = useState('profile');
  const [profile, setProfile] = useState({ fullName: '', email: '', phone: '', address: '', gender: '0' });
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setProfile({
      fullName: user?.fullName || '',
      email: user?.email || '',
      phone: user?.phone || '',
      address: user?.address || '',
      gender: String(user?.gender ?? 0),
    });
    setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
    setTab('profile');
    setError('');
    setSuccess('');
  }, [isOpen, user]);

  if (!isOpen) return null;

  const updateProfileField = (event) => {
    const { name, value } = event.target;
    setProfile((current) => ({ ...current, [name]: value }));
  };

  const submitProfile = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const response = await authApi.updateProfile({ ...profile, gender: Number(profile.gender) });
      const updated = response?.data?.data;
      if (!updated) throw new Error('Máy chủ không trả về thông tin tài khoản mới.');
      onProfileUpdated(updated);
      setSuccess(response?.data?.message || 'Đã cập nhật thông tin cá nhân.');
    } catch (submitError) {
      setError(responseMessage(submitError, 'Không thể cập nhật thông tin. Vui lòng thử lại.'));
    } finally {
      setBusy(false);
    }
  };

  const submitPassword = async (event) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setSuccess('');
    try {
      const response = await authApi.changePassword(password);
      setPassword({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setSuccess(response?.data?.message || 'Đổi mật khẩu thành công.');
    } catch (submitError) {
      setError(responseMessage(submitError, 'Không thể đổi mật khẩu. Vui lòng thử lại.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/60 p-3 sm:p-6" onMouseDown={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }}>
      <section role="dialog" aria-modal="true" aria-labelledby="account-modal-title" className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-5 shadow-2xl sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 id="account-modal-title" className="text-xl font-bold text-slate-900">Quản lý tài khoản</h2>
            <p className="mt-1 text-sm text-slate-500">Xem và cập nhật hồ sơ đăng nhập của bạn.</p>
          </div>
          <button type="button" onClick={onClose} disabled={busy} aria-label="Đóng" className="rounded-lg px-3 py-1 text-xl text-slate-500 hover:bg-slate-100 disabled:opacity-50">×</button>
        </div>

        <div className="mt-5 flex gap-2 border-b border-slate-200" role="tablist" aria-label="Tài khoản">
          <button type="button" role="tab" aria-selected={tab === 'profile'} onClick={() => { setTab('profile'); setError(''); setSuccess(''); }} className={`border-b-2 px-3 py-2 text-sm font-semibold ${tab === 'profile' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500'}`}>Thông tin cá nhân</button>
          <button type="button" role="tab" aria-selected={tab === 'password'} onClick={() => { setTab('password'); setError(''); setSuccess(''); }} className={`border-b-2 px-3 py-2 text-sm font-semibold ${tab === 'password' ? 'border-blue-600 text-blue-700' : 'border-transparent text-slate-500'}`}>Đổi mật khẩu</button>
        </div>

        {error && <p role="alert" className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        {success && <p role="status" className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700">{success}</p>}

        {tab === 'profile' ? (
          <form className="mt-5 space-y-4" onSubmit={submitProfile}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1 text-sm font-medium text-slate-700">Họ và tên<input required minLength={2} maxLength={120} name="fullName" value={profile.fullName} onChange={updateProfileField} className={inputClass} autoComplete="name" /></label>
              <label className="space-y-1 text-sm font-medium text-slate-700">Email<input required type="email" maxLength={150} name="email" value={profile.email} onChange={updateProfileField} className={inputClass} autoComplete="email" /></label>
              <label className="space-y-1 text-sm font-medium text-slate-700">Số điện thoại<input type="tel" name="phone" value={profile.phone} onChange={updateProfileField} className={inputClass} autoComplete="tel" placeholder="Chưa cập nhật" /></label>
              <label className="space-y-1 text-sm font-medium text-slate-700">Giới tính<select name="gender" value={profile.gender} onChange={updateProfileField} className={inputClass}><option value="0">Chưa cung cấp / Khác</option><option value="1">Nam</option><option value="2">Nữ</option></select></label>
            </div>
            <label className="block space-y-1 text-sm font-medium text-slate-700">Địa chỉ<textarea maxLength={255} name="address" value={profile.address} onChange={updateProfileField} className={`${inputClass} min-h-20 resize-y`} autoComplete="street-address" placeholder="Chưa cập nhật" /></label>
            <div className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Vai trò tài khoản: <strong className="text-slate-900">{user?.role === 'ADMIN' ? 'Quản trị viên' : 'Khách hàng'}</strong></div>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Đóng</button>
              <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60">{busy ? 'Đang lưu…' : 'Lưu thông tin'}</button>
            </div>
          </form>
        ) : (
          <form className="mt-5 space-y-4" onSubmit={submitPassword}>
            <label className="block space-y-1 text-sm font-medium text-slate-700">Mật khẩu hiện tại<input required type="password" autoComplete="current-password" value={password.currentPassword} onChange={(event) => setPassword((current) => ({ ...current, currentPassword: event.target.value }))} className={inputClass} /></label>
            <label className="block space-y-1 text-sm font-medium text-slate-700">Mật khẩu mới<input required minLength={8} maxLength={100} type="password" autoComplete="new-password" value={password.newPassword} onChange={(event) => setPassword((current) => ({ ...current, newPassword: event.target.value }))} className={inputClass} /><span className="block text-xs font-normal text-slate-500">Tối thiểu 8 ký tự, gồm chữ hoa, chữ thường và chữ số.</span></label>
            <label className="block space-y-1 text-sm font-medium text-slate-700">Xác nhận mật khẩu mới<input required type="password" autoComplete="new-password" value={password.confirmPassword} onChange={(event) => setPassword((current) => ({ ...current, confirmPassword: event.target.value }))} className={inputClass} /></label>
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} disabled={busy} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50">Đóng</button>
              <button type="submit" disabled={busy} className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60">{busy ? 'Đang cập nhật…' : 'Đổi mật khẩu'}</button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
