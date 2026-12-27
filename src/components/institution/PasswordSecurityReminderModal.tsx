'use client';

import React, { useEffect, useState } from 'react';
import { ShieldCheck, X, Loader2, Check } from 'lucide-react';
import { useRoleAuth } from '@/context/RoleAuthContext';
import { useToast } from '@/context/ToastContext';

/**
 * Non-blocking security reminder modal shown after login when a user signed in
 * with a temporary/default password. Users can update their password inline
 * or dismiss to continue working immediately.
 */
export const PasswordSecurityReminderModal: React.FC = () => {
  const { user } = useRoleAuth();
  const { showToast } = useToast();

  const [open, setOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!user?.userId || !user?.mustChangePassword) {
      setOpen(false);
      return;
    }
    try {
      const dismissedKey = `alpha_pwd_reminder_dismissed_${user.userId}`;
      if (window.sessionStorage.getItem(dismissedKey) === '1') {
        return;
      }
    } catch {
      // Ignore sessionStorage restrictions
    }
    setOpen(true);
  }, [user?.userId, user?.mustChangePassword]);

  const handleDismiss = () => {
    setOpen(false);
    if (user?.userId) {
      try {
        window.sessionStorage.setItem(`alpha_pwd_reminder_dismissed_${user.userId}`, '1');
      } catch {
        // Ignore sessionStorage restrictions
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (newPassword.length < 8) {
      setErrorMsg('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New passwords do not match.');
      return;
    }
    try {
      setSubmitting(true);
      const res = await fetch('/api/auth/change-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        setErrorMsg(json.error || 'Could not update password.');
        return;
      }
      showToast('Password updated successfully.', 'success');
      handleDismiss();
    } catch {
      setErrorMsg('Failed to update password. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-[1px] flex items-center justify-center p-4"
      onClick={handleDismiss}
    >
      <div
        className="w-full max-w-sm bg-white rounded-xl border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-sky-50 text-[#185adb] flex items-center justify-center">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <h3 className="text-sm font-semibold text-slate-900">Change Temporary Password</h3>
          </div>
          <button
            type="button"
            onClick={handleDismiss}
            className="text-slate-400 hover:text-slate-700 cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-3 text-xs">
          <p className="text-slate-600 leading-relaxed">
            You signed in with a temporary password. Update it now for better account security, or continue and change it later.
          </p>

          {errorMsg && (
            <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
              {errorMsg}
            </div>
          )}

          <div>
            <label className="block font-medium text-slate-700 mb-1">Current Password</label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Temporary password"
              className="w-full h-9 px-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">New Password</label>
            <input
              type="password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="At least 8 characters"
              className="w-full h-9 px-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">Confirm New Password</label>
            <input
              type="password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repeat new password"
              className="w-full h-9 px-3 border border-slate-200 rounded-lg focus:outline-none focus:border-[#185adb]"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={handleDismiss}
              className="h-8 px-3 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 font-medium cursor-pointer"
            >
              Later
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-8 px-3.5 rounded-lg bg-[#185adb] hover:bg-[#1344a8] text-white font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>{submitting ? 'Updating...' : 'Update Password'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
