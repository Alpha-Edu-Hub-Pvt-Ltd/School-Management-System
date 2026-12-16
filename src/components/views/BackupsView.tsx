'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Database,
  Cloud,
  Download,
  Trash2,
  RefreshCw,
  Play,
  ShieldCheck,
  HardDrive,
  Clock,
  FileArchive,
  FileJson,
  Copy,
  ExternalLink,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Building2,
  Terminal,
  X,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

interface BackupObject {
  key: string;
  fileName: string;
  type: 'full_dump' | 'tenant_snapshot';
  sizeBytes: number;
  lastModified: string;
  etag: string;
}

interface BackupSummary {
  totalCount: number;
  fullDumpCount: number;
  tenantSnapshotCount: number;
  totalSizeBytes: number;
  latestBackupAt: string | null;
  rpoHours: number | null;
  rpoHealthy: boolean;
  scheduleLabel: string;
  retentionDays: number;
}

interface InstitutionOption {
  id: string;
  name: string;
  slug: string;
}

interface WorkflowRun {
  id: number;
  status: string;
  conclusion: string | null;
  createdAt: string;
  htmlUrl: string;
  event: string;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, idx);
  return `${val >= 10 || idx === 0 ? val.toFixed(0) : val.toFixed(1)} ${units[idx]}`;
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatRelativeAge(iso: string | null): string {
  if (!iso) return 'No snapshots yet';
  const diffMs = Date.now() - new Date(iso).getTime();
  if (diffMs < 60_000) return 'Just now';
  const mins = Math.floor(diffMs / 60_000);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ${mins % 60}m ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export const BackupsView: React.FC = () => {
  const { success, error: toastError, info } = useToast();

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [r2Configured, setR2Configured] = useState(false);
  const [githubTriggerConfigured, setGithubTriggerConfigured] = useState(false);
  const [actionsUrl, setActionsUrl] = useState('');
  const [summary, setSummary] = useState<BackupSummary | null>(null);
  const [backups, setBackups] = useState<BackupObject[]>([]);
  const [institutions, setInstitutions] = useState<InstitutionOption[]>([]);
  const [recentRuns, setRecentRuns] = useState<WorkflowRun[]>([]);

  const [filterType, setFilterType] = useState<'all' | 'full_dump' | 'tenant_snapshot'>('all');
  const [selectedInstId, setSelectedInstId] = useState<string>('');
  const [isTriggering, setIsTriggering] = useState(false);
  const [isSnapshotting, setIsSnapshotting] = useState<'r2' | 'download' | null>(null);
  const [downloadingKey, setDownloadingKey] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BackupObject | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [selectedRestoreKey, setSelectedRestoreKey] = useState<string>('');

  const loadBackups = useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await fetch('/api/superadmin/backups', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to load backup inventory');
      }
      setR2Configured(Boolean(data.r2Configured));
      setGithubTriggerConfigured(Boolean(data.githubTriggerConfigured));
      setActionsUrl(data.actionsUrl || '');
      setSummary(data.summary || null);
      setBackups(data.backups || []);
      setInstitutions(data.institutions || []);
      setRecentRuns(data.recentRuns || []);
      if (!selectedInstId && data.institutions?.length > 0) {
        setSelectedInstId(data.institutions[0].id);
      }
      if (!selectedRestoreKey && data.backups?.length > 0) {
        const firstDump = data.backups.find((b: BackupObject) => b.type === 'full_dump');
        if (firstDump) setSelectedRestoreKey(firstDump.fileName);
      }
    } catch (err: any) {
      toastError(err?.message || 'Unable to load backups');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [selectedInstId, selectedRestoreKey, toastError]);

  useEffect(() => {
    loadBackups(false);
  }, [loadBackups]);

  const handleTriggerBackup = async () => {
    if (isTriggering) return;
    setIsTriggering(true);
    try {
      const res = await fetch('/api/superadmin/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'trigger_backup' }),
      });
      const data = await res.json();
      if (data.success) {
        success(data.message || 'Backup workflow dispatched.');
        setTimeout(() => loadBackups(true), 2500);
      } else if (data.needsToken && data.actionsUrl) {
        info('GITHUB_BACKUP_TOKEN not set — opening GitHub Actions workflow page.');
        window.open(data.actionsUrl, '_blank', 'noopener,noreferrer');
      } else {
        toastError(data.error || 'Failed to trigger backup');
      }
    } catch (err: any) {
      toastError(err?.message || 'Failed to trigger backup');
    } finally {
      setIsTriggering(false);
    }
  };

  const handleDownload = async (item: BackupObject) => {
    setDownloadingKey(item.key);
    try {
      const res = await fetch('/api/superadmin/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'download_url', key: item.key }),
      });
      const data = await res.json();
      if (!res.ok || !data.success || !data.url) {
        throw new Error(data.error || 'Failed to generate download link');
      }
      window.open(data.url, '_blank', 'noopener,noreferrer');
      success(`Signed download link generated for ${item.fileName}`);
    } catch (err: any) {
      toastError(err?.message || 'Download failed');
    } finally {
      setDownloadingKey(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || isDeleting) return;
    setIsDeleting(true);
    try {
      const res = await fetch('/api/superadmin/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_backup', key: deleteTarget.key }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete backup');
      }
      success(`Deleted ${deleteTarget.fileName} from R2`);
      setDeleteTarget(null);
      await loadBackups(true);
    } catch (err: any) {
      toastError(err?.message || 'Delete failed');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleTenantSnapshot = async (saveToR2: boolean) => {
    if (!selectedInstId) {
      toastError('Select an institution first.');
      return;
    }
    setIsSnapshotting(saveToR2 ? 'r2' : 'download');
    try {
      const res = await fetch('/api/superadmin/backups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'export_tenant_snapshot',
          institutionId: selectedInstId,
          saveToR2,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Snapshot failed');
      }

      if (saveToR2) {
        success(`Tenant snapshot saved to R2 (${data.fileName})`);
        await loadBackups(true);
      } else if (data.snapshotJson) {
        const blob = new Blob([data.snapshotJson], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = data.fileName || 'tenant-snapshot.json';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        success(`Downloaded ${data.fileName}`);
      }
    } catch (err: any) {
      toastError(err?.message || 'Tenant snapshot failed');
    } finally {
      setIsSnapshotting(null);
    }
  };

  const filteredBackups = backups.filter((b) =>
    filterType === 'all' ? true : b.type === filterType
  );

  const restoreFile = selectedRestoreKey || 'alphaeduhub_YYYY-MM-DD_HH-MM.dump';
  const fullRestoreCmd = `pg_restore --clean --if-exists --no-owner --no-acl -d "$DIRECT_URL" "${restoreFile}"`;
  const singleTableRestoreCmd = `pg_restore --data-only --table=students -d "$DIRECT_URL" "${restoreFile}"`;

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200/80 p-10 flex items-center justify-center gap-3 text-sm text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin text-[#3e83f7]" />
        <span>Loading Cloudflare R2 backup vault...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header Banner */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200/80 flex items-center justify-center text-[#3e83f7]">
              <Database className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900 tracking-tight">
                  Backups &amp; Disaster Recovery
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase tracking-wider bg-slate-900 text-white">
                  <ShieldCheck className="w-3 h-3 text-sky-400" />
                  Root Owner Only
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Off-site PostgreSQL archives on Cloudflare R2 (0 egress) &amp; isolated tenant JSON snapshots.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {actionsUrl && (
            <a
              href={actionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
              GitHub Actions
            </a>
          )}
          <button
            type="button"
            onClick={() => loadBackups(true)}
            disabled={refreshing}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={cn('w-3.5 h-3.5', refreshing && 'animate-spin text-[#3e83f7]')} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleTriggerBackup}
            disabled={isTriggering}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3e83f7] hover:bg-[#2563eb] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
          >
            {isTriggering ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            {githubTriggerConfigured ? 'Run Backup Now' : 'Trigger via Actions'}
          </button>
        </div>
      </div>

      {!r2Configured && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-4 flex items-start gap-3 text-xs text-amber-900">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Cloudflare R2 environment variables are not active on this server.</p>
            <p className="text-amber-800 mt-0.5">
              Ensure <code className="font-mono">R2_ACCOUNT_ID</code>, <code className="font-mono">R2_ACCESS_KEY_ID</code>,{' '}
              <code className="font-mono">R2_SECRET_ACCESS_KEY</code>, and <code className="font-mono">R2_BUCKET_NAME</code> are set in Vercel.
            </p>
          </div>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Latest Snapshot</span>
            <Clock className="w-4 h-4 text-[#3e83f7]" />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <span className="text-lg font-bold text-slate-900">
              {formatRelativeAge(summary?.latestBackupAt || null)}
            </span>
            {summary?.latestBackupAt && (
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide',
                  summary.rpoHealthy
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-amber-50 text-amber-700 border border-amber-200'
                )}
              >
                {summary.rpoHealthy ? 'RPO Healthy' : 'Check Schedule'}
              </span>
            )}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            {formatDateTime(summary?.latestBackupAt || null)}
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Archives in R2</span>
            <FileArchive className="w-4 h-4 text-sky-600" />
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900">
            {summary?.totalCount ?? 0}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            {summary?.fullDumpCount ?? 0} full dumps · {summary?.tenantSnapshotCount ?? 0} tenant JSONs
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>R2 Storage Used</span>
            <HardDrive className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900">
            {formatBytes(summary?.totalSizeBytes ?? 0)}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Zero egress fees on restores &amp; downloads
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center justify-between text-xs text-slate-500 font-medium">
            <span>Policy &amp; Retention</span>
            <Cloud className="w-4 h-4 text-indigo-600" />
          </div>
          <div className="mt-2 text-lg font-bold text-slate-900">
            {summary?.scheduleLabel || 'Every 6h (UTC)'}
          </div>
          <p className="mt-1 text-[11px] text-slate-400">
            Auto-prunes archives older than {summary?.retentionDays ?? 30} days
          </p>
        </div>
      </div>

      {/* Per-Tenant Snapshot + Restore Commands */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-4">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-50 text-[#3e83f7] flex items-center justify-center">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">Single-Tenant Snapshot</h3>
              <p className="text-[11px] text-slate-500">
                Export one school&apos;s data before risky edits without touching other schools.
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-[11px] font-semibold text-slate-600 uppercase tracking-wider block">
              Target Institution
            </label>
            <select
              value={selectedInstId}
              onChange={(e) => setSelectedInstId(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-[#3e83f7]"
            >
              {institutions.length === 0 ? (
                <option value="">No institutions found</option>
              ) : (
                institutions.map((inst) => (
                  <option key={inst.id} value={inst.id}>
                    {inst.name} ({inst.slug})
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              disabled={!selectedInstId || !r2Configured || isSnapshotting !== null}
              onClick={() => handleTenantSnapshot(true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSnapshotting === 'r2' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Cloud className="w-3.5 h-3.5" />
              )}
              Save to R2
            </button>
            <button
              type="button"
              disabled={!selectedInstId || isSnapshotting !== null}
              onClick={() => handleTenantSnapshot(false)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSnapshotting === 'download' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              Download JSON
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                <Terminal className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">Disaster Recovery Commands</h3>
                <p className="text-[11px] text-slate-500">
                  Run against a downloaded <code className="font-mono">.dump</code> file using PostgreSQL 17 client.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <div className="rounded-xl bg-slate-950 text-slate-100 p-3 font-mono text-[11px] flex items-center justify-between gap-3">
              <div className="min-w-0 truncate">
                <span className="text-slate-400 select-none mr-2"># Full DB restore:</span>
                <span className="text-sky-300">{fullRestoreCmd}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(fullRestoreCmd);
                  success('Full restore command copied');
                }}
                className="shrink-0 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                title="Copy command"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="rounded-xl bg-slate-950 text-slate-100 p-3 font-mono text-[11px] flex items-center justify-between gap-3">
              <div className="min-w-0 truncate">
                <span className="text-slate-400 select-none mr-2"># Single table:</span>
                <span className="text-emerald-300">{singleTableRestoreCmd}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(singleTableRestoreCmd);
                  success('Single-table restore command copied');
                }}
                className="shrink-0 p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 cursor-pointer"
                title="Copy command"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Recent GitHub Workflow Runs (when token is configured) */}
      {recentRuns.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
          <h3 className="text-sm font-bold text-slate-900">Recent Automated Backup Runs</h3>
          <div className="grid grid-cols-1 md:grid-cols-5 gap-2.5">
            {recentRuns.map((run) => (
              <a
                key={run.id}
                href={run.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="p-3 rounded-xl border border-slate-200/80 hover:border-sky-300 bg-slate-50/50 hover:bg-sky-50/40 transition-colors flex flex-col gap-1"
              >
                <div className="flex items-center justify-between">
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full',
                      run.conclusion === 'success'
                        ? 'bg-emerald-50 text-emerald-700'
                        : run.status !== 'completed'
                        ? 'bg-sky-50 text-[#3e83f7]'
                        : 'bg-rose-50 text-rose-700'
                    )}
                  >
                    {run.conclusion === 'success' && <CheckCircle2 className="w-3 h-3" />}
                    {run.conclusion || run.status}
                  </span>
                  <ExternalLink className="w-3 h-3 text-slate-400" />
                </div>
                <span className="text-[11px] font-medium text-slate-700 mt-1">
                  {formatDateTime(run.createdAt)}
                </span>
                <span className="text-[10px] text-slate-400 uppercase font-mono">{run.event}</span>
              </a>
            ))}
          </div>
        </div>
      )}

      {/* R2 Archive Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Cloudflare R2 Backup Vault</h3>
            <p className="text-[11px] text-slate-500">
              All files stored under <code className="font-mono">backups/</code> in your R2 bucket.
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-semibold">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'full_dump', label: 'Full DB (.dump)' },
                { id: 'tenant_snapshot', label: 'Tenant (.json)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setFilterType(opt.id)}
                className={cn(
                  'px-3 py-1 rounded-lg transition-colors cursor-pointer',
                  filterType === opt.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {filteredBackups.length === 0 ? (
          <div className="p-10 text-center text-xs text-slate-500">
            No backup archives found for this filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-[10.5px] font-mono font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4">Archive File</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Size</th>
                  <th className="py-3 px-4">Created</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredBackups.map((item) => (
                  <tr
                    key={item.key}
                    onClick={() => item.type === 'full_dump' && setSelectedRestoreKey(item.fileName)}
                    className={cn(
                      'hover:bg-sky-50/40 transition-colors',
                      selectedRestoreKey === item.fileName && 'bg-sky-50/50'
                    )}
                  >
                    <td className="py-3 px-4 font-mono font-medium text-slate-800">
                      <div className="flex items-center gap-2">
                        {item.type === 'full_dump' ? (
                          <FileArchive className="w-4 h-4 text-[#3e83f7] shrink-0" />
                        ) : (
                          <FileJson className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        <span className="truncate max-w-[320px]" title={item.key}>
                          {item.fileName}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={cn(
                          'inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wide',
                          item.type === 'full_dump'
                            ? 'bg-sky-50 text-[#3e83f7] border border-sky-200/80'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200/80'
                        )}
                      >
                        {item.type === 'full_dump' ? 'Full PG Dump' : 'Tenant JSON'}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600">{formatBytes(item.sizeBytes)}</td>
                    <td className="py-3 px-4 text-slate-600">
                      <div>{formatDateTime(item.lastModified)}</div>
                      <div className="text-[10px] text-slate-400">{formatRelativeAge(item.lastModified)}</div>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownload(item);
                          }}
                          disabled={downloadingKey === item.key}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 hover:bg-sky-100 text-[#3e83f7] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {downloadingKey === item.key ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          Download
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDeleteTarget(item);
                          }}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          title="Delete from R2"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-rose-50 text-rose-600 flex items-center justify-center">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">Delete Backup Archive?</h4>
                  <p className="text-xs text-slate-500">This permanently removes the file from Cloudflare R2.</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !isDeleting && setDeleteTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 font-mono text-xs text-slate-700 break-all">
              {deleteTarget.key}
            </div>

            <div className="flex justify-end gap-2.5">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {isDeleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
