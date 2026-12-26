'use client';

import React, { useState } from 'react';
import { UserPlus, Loader2, Copy, Check, ShieldCheck } from 'lucide-react';

interface SchoolAdminInviteCardProps {
  institutionId: string;
  institutionName?: string;
  currentAdminEmail?: string | null;
}

export const SchoolAdminInviteCard: React.FC<SchoolAdminInviteCardProps> = ({
  institutionId,
  institutionName,
  currentAdminEmail,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState(currentAdminEmail || '');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invite, setInvite] = useState<{ adminEmail: string; inviteUrl: string; expiresAt: string } | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInvite(null);
    setLoading(true);
    try {
      const res = await fetch(`/api/institutions/${institutionId}/admin`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), phone: phone.trim() || undefined }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setError(data.error || 'Could not assign School Admin.');
      } else {
        setInvite({
          adminEmail: data.adminEmail,
          inviteUrl: data.inviteUrl,
          expiresAt: data.expiresAt,
        });
      }
    } catch {
      setError('Network error creating School Admin invite.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    if (!invite?.inviteUrl) return;
    try {
      await navigator.clipboard.writeText(invite.inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
      <h3 className="flex items-center gap-2 text-base font-semibold text-slate-900">
        <UserPlus className="h-5 w-5 text-[#185adb]" />
        Assign / Invite School Admin
      </h3>
      <p className="mt-1 text-xs text-slate-500">
        Generate a secure 48-hour single-use password setup link for the administrator of {institutionName || 'this school'}. No hardcoded passwords.
      </p>

      <form onSubmit={handleSubmit} className="mt-4 grid gap-3 sm:grid-cols-3 text-xs">
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Admin Full Name"
          className="rounded-xl border border-slate-300 px-3 py-2 focus:border-[#185adb] focus:outline-none"
        />
        <input
          required
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Admin Email"
          className="rounded-xl border border-slate-300 px-3 py-2 focus:border-[#185adb] focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#185adb] px-4 py-2 font-bold text-white hover:bg-[#144bb8] disabled:opacity-60"
        >
          {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
          Create & Generate Invite
        </button>
      </form>

      <input
        value={phone}
        onChange={(e) => setPhone(e.target.value)}
        placeholder="Admin Phone (optional)"
        className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-xs focus:border-[#185adb] focus:outline-none sm:w-64"
      />

      {error && (
        <div role="alert" className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {invite && (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-950">
          <div className="flex items-center gap-1.5 font-bold text-emerald-800">
            <ShieldCheck className="h-4 w-4" />
            Invite Ready for {invite.adminEmail}
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 rounded-lg bg-white p-2 ring-1 ring-emerald-200">
            <code className="truncate font-mono text-[11px] text-[#185adb]">{invite.inviteUrl}</code>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex shrink-0 items-center gap-1 rounded bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-200"
            >
              {copied ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default SchoolAdminInviteCard;
