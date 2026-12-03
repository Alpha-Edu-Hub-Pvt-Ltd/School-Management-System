import { ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatTimeAgo(dateString: string | Date): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffInSeconds = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));

  if (diffInSeconds < 60) {
    return 'Just now';
  }
  const diffInMinutes = Math.floor(diffInSeconds / 60);
  if (diffInMinutes < 60) {
    return `${diffInMinutes} min ago`;
  }
  const diffInHours = Math.floor(diffInMinutes / 60);
  if (diffInHours < 24) {
    return `${diffInHours} ${diffInHours === 1 ? 'hr' : 'hrs'} ago`;
  }
  const diffInDays = Math.floor(diffInHours / 24);
  if (diffInDays < 30) {
    return `${diffInDays} ${diffInDays === 1 ? 'day' : 'days'} ago`;
  }
  const diffInMonths = Math.floor(diffInDays / 30);
  return `${diffInMonths} ${diffInMonths === 1 ? 'month' : 'months'} ago`;
}

export function formatIndianCurrency(amount: number): string {
  if (amount >= 10000000) {
    return `₹${(amount / 10000000).toFixed(1)}Cr`;
  }
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(1)}L`;
  }
  if (amount >= 1000) {
    return `₹${(amount / 1000).toFixed(1)}k`;
  }
  return `₹${amount.toLocaleString('en-IN')}`;
}

/**
 * Resolves the primary Gmail/email where the institution's onboarding/admin
 * credentials were delivered (`notes.admin_email`), falling back to `contact_email`.
 */
export function getInstitutionCredentialEmail(inst?: {
  contact_email?: string | null;
  notes?: unknown;
} | null): string {
  if (!inst) return 'Not provided';
  let adminEmail = '';
  try {
    const rawNotes = inst.notes;
    if (rawNotes) {
      const parsed = typeof rawNotes === 'string' ? JSON.parse(rawNotes) : rawNotes;
      if (parsed && typeof parsed === 'object' && typeof (parsed as any).admin_email === 'string') {
        adminEmail = (parsed as any).admin_email.trim();
      }
    }
  } catch {
    // Ignore malformed JSON notes
  }
  return adminEmail || (inst.contact_email || '').trim() || 'Not provided';
}
