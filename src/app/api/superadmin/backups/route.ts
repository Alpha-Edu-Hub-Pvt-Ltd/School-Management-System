import { NextResponse } from 'next/server';
import { requireRootOwner } from '@/lib/auth/guards';
import { query, getHttpErrorStatus } from '@/lib/db';
import { isValidUUID } from '@/lib/tenant';
import { logInstitutionAudit } from '@/lib/audit';
import { exportTenantSnapshot } from '@/lib/backup/tenant-snapshot';
import {
  isR2Configured,
  listObjectsInR2,
  getSignedR2Url,
  deleteObjectFromR2,
  uploadObjectToR2,
} from '@/lib/storage/r2';

export const dynamic = 'force-dynamic';

const GITHUB_OWNER = 'Alpha-Edu-Hub-Pvt-Ltd';
const GITHUB_REPO = 'School-Management-System';
const BACKUP_WORKFLOW_FILE = 'db-backup-r2.yml';
const ACTIONS_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/actions/workflows/${BACKUP_WORKFLOW_FILE}`;

function getGitHubToken(): string | null {
  return (process.env.GITHUB_BACKUP_TOKEN || process.env.GITHUB_PAT || '').trim() || null;
}

function isSafeBackupKey(key: unknown): key is string {
  if (typeof key !== 'string') return false;
  const trimmed = key.trim();
  return (
    trimmed.startsWith('backups/') &&
    !trimmed.includes('..') &&
    !trimmed.includes('\\') &&
    trimmed.length > 'backups/'.length
  );
}

export async function GET(request: Request) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  try {
    const r2Configured = isR2Configured();
    const githubToken = getGitHubToken();

    const [objects, institutions] = await Promise.all([
      r2Configured ? listObjectsInR2('backups/', 200) : Promise.resolve([]),
      query(`SELECT id, name, slug FROM institutions ORDER BY name ASC;`),
    ]);

    const backups = objects.map((obj) => {
      const fileName = obj.key.split('/').pop() || obj.key;
      const isTenantSnapshot = obj.key.startsWith('backups/tenants/') || fileName.endsWith('.json');
      return {
        key: obj.key,
        fileName,
        type: isTenantSnapshot ? ('tenant_snapshot' as const) : ('full_dump' as const),
        sizeBytes: obj.sizeBytes,
        lastModified: obj.lastModified,
        etag: obj.etag,
      };
    });

    const fullDumps = backups.filter((b) => b.type === 'full_dump');
    const latestFullDump = fullDumps[0] || backups[0] || null;
    const latestBackupAt = latestFullDump?.lastModified || null;
    const rpoHours = latestBackupAt
      ? Math.max(0, (Date.now() - new Date(latestBackupAt).getTime()) / (1000 * 60 * 60))
      : null;

    let recentRuns: Array<{
      id: number;
      status: string;
      conclusion: string | null;
      createdAt: string;
      htmlUrl: string;
      event: string;
    }> = [];

    if (githubToken) {
      try {
        const ghRes = await fetch(
          `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/actions/workflows/${BACKUP_WORKFLOW_FILE}/runs?per_page=5`,
          {
            headers: {
              Accept: 'application/vnd.github+json',
              Authorization: `Bearer ${githubToken}`,
              'X-GitHub-Api-Version': '2022-11-28',
            },
            cache: 'no-store',
          }
        );
        if (ghRes.ok) {
          const ghData = await ghRes.json();
          recentRuns = (ghData.workflow_runs || []).map((run: any) => ({
            id: run.id,
            status: run.status,
            conclusion: run.conclusion,
            createdAt: run.created_at,
            htmlUrl: run.html_url,
            event: run.event,
          }));
        }
      } catch {
        // Non-blocking GitHub API lookup
      }
    }

    return NextResponse.json({
      success: true,
      r2Configured,
      githubTriggerConfigured: Boolean(githubToken),
      actionsUrl: ACTIONS_URL,
      summary: {
        totalCount: backups.length,
        fullDumpCount: fullDumps.length,
        tenantSnapshotCount: backups.length - fullDumps.length,
        totalSizeBytes: backups.reduce((sum, b) => sum + b.sizeBytes, 0),
        latestBackupAt,
        rpoHours: rpoHours !== null ? Number(rpoHours.toFixed(1)) : null,
        rpoHealthy: rpoHours !== null && rpoHours <= 7,
        scheduleLabel: 'Every 6h (UTC)',
        retentionDays: 30,
      },
      backups,
      institutions: institutions.map((inst) => ({
        id: inst.id,
        name: inst.name,
        slug: inst.slug,
      })),
      recentRuns,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Failed to load backup inventory' },
      { status: getHttpErrorStatus(error) }
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireRootOwner(request);
  if (!auth.ok) return auth.response;

  try {
    const body = await request.json().catch(() => ({}));
    const action = typeof body?.action === 'string' ? body.action : '';

    if (action === 'trigger_backup') {
      const githubToken = getGitHubToken();
      if (!githubToken) {
        return NextResponse.json({
          success: false,
          needsToken: true,
          actionsUrl: ACTIONS_URL,
          error:
            'GITHUB_BACKUP_TOKEN is not configured in server environment variables. Add a GitHub PAT with Actions write permission or trigger the workflow from GitHub Actions.',
        }, { status: 400 });
      }

      const dispatchRes = await fetch(
        `https://api.github.com/repos/${GITHUB_OWNER}/${GITHUB_REPO}/actions/workflows/${BACKUP_WORKFLOW_FILE}/dispatches`,
        {
          method: 'POST',
          headers: {
            Accept: 'application/vnd.github+json',
            Authorization: `Bearer ${githubToken}`,
            'Content-Type': 'application/json',
            'X-GitHub-Api-Version': '2022-11-28',
          },
          body: JSON.stringify({ ref: 'main' }),
        }
      );

      if (!dispatchRes.ok) {
        const errText = await dispatchRes.text().catch(() => '');
        return NextResponse.json(
          {
            success: false,
            error: `GitHub Actions dispatch failed (${dispatchRes.status}): ${errText.slice(0, 180)}`,
          },
          { status: 502 }
        );
      }

      await logInstitutionAudit({
        actorName: auth.actor.name || 'Root Owner',
        actorEmail: auth.actor.email,
        action: 'BACKUP_WORKFLOW_DISPATCHED',
        entity: 'system_backups',
        details: 'Manually triggered full PostgreSQL backup workflow to Cloudflare R2.',
        severity: 'info',
      });

      return NextResponse.json({
        success: true,
        message: 'Backup workflow dispatched to GitHub Actions. New archive will appear in R2 in ~1–2 minutes.',
      });
    }

    if (action === 'download_url') {
      const key = body?.key;
      if (!isSafeBackupKey(key)) {
        return NextResponse.json({ success: false, error: 'Invalid backup object key' }, { status: 400 });
      }

      const { url } = getSignedR2Url({
        method: 'GET',
        key: key.trim(),
        expiresInSeconds: 300,
      });

      await logInstitutionAudit({
        actorName: auth.actor.name || 'Root Owner',
        actorEmail: auth.actor.email,
        action: 'BACKUP_DOWNLOAD_URL_ISSUED',
        entity: 'system_backups',
        entityId: key.trim(),
        details: `Generated 5-minute presigned R2 download URL for ${key.trim()}.`,
        severity: 'warning',
      });

      return NextResponse.json({ success: true, url, expiresInSeconds: 300 });
    }

    if (action === 'delete_backup') {
      const key = body?.key;
      if (!isSafeBackupKey(key)) {
        return NextResponse.json({ success: false, error: 'Invalid backup object key' }, { status: 400 });
      }

      await deleteObjectFromR2(key.trim());

      await logInstitutionAudit({
        actorName: auth.actor.name || 'Root Owner',
        actorEmail: auth.actor.email,
        action: 'BACKUP_OBJECT_DELETED',
        entity: 'system_backups',
        entityId: key.trim(),
        details: `Deleted backup archive ${key.trim()} from Cloudflare R2.`,
        severity: 'critical',
      });

      return NextResponse.json({ success: true, deletedKey: key.trim() });
    }

    if (action === 'export_tenant_snapshot') {
      const institutionId = typeof body?.institutionId === 'string' ? body.institutionId.trim() : '';
      const saveToR2 = Boolean(body?.saveToR2);

      if (!isValidUUID(institutionId)) {
        return NextResponse.json({ success: false, error: 'Valid institutionId is required' }, { status: 400 });
      }

      let snapshot;
      try {
        snapshot = await exportTenantSnapshot({
          institutionId,
          exportedBy: auth.actor.email,
          trigger: 'MANUAL_EXPORT',
        });
      } catch (err: any) {
        if (err?.message === 'Institution not found') {
          return NextResponse.json({ success: false, error: 'Institution not found' }, { status: 404 });
        }
        return NextResponse.json(
          { success: false, error: `Tenant snapshot failed: ${err?.message || 'Required table query failed'}` },
          { status: getHttpErrorStatus(err, 500) }
        );
      }

      const institution = snapshot.institution;
      const slug = String(institution.slug || institution.id)
        .toLowerCase()
        .replace(/[^a-z0-9-_]/g, '-');
      const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
      const fileName = `tenant_${slug}_${stamp}.json`;
      const jsonString = JSON.stringify(snapshot, null, 2);

      if (saveToR2) {
        const key = `backups/tenants/${fileName}`;
        await uploadObjectToR2({
          key,
          body: jsonString,
          contentType: 'application/json',
        });

        await logInstitutionAudit({
          institutionId,
          actorName: auth.actor.name || 'Root Owner',
          actorEmail: auth.actor.email,
          action: 'TENANT_SNAPSHOT_SAVED_TO_R2',
          entity: 'system_backups',
          entityId: key,
          details: `Saved verified v2 tenant snapshot for ${institution.name} (${snapshot.counts.institutional_students} students, ${snapshot.counts.institutional_staff} staff, sha256=${snapshot.checksumSha256.slice(0, 12)}) to R2: ${key}.`,
          severity: 'info',
        });

        return NextResponse.json({
          success: true,
          key,
          fileName,
          counts: snapshot.counts,
          checksumSha256: snapshot.checksumSha256,
          missingOptionalTables: snapshot.missingOptionalTables,
        });
      }

      await logInstitutionAudit({
        institutionId,
        actorName: auth.actor.name || 'Root Owner',
        actorEmail: auth.actor.email,
        action: 'TENANT_SNAPSHOT_DOWNLOADED',
        entity: 'system_backups',
        entityId: institutionId,
        details: `Downloaded verified v2 JSON tenant snapshot for ${institution.name} (sha256=${snapshot.checksumSha256.slice(0, 12)}).`,
        severity: 'info',
      });

      return NextResponse.json({
        success: true,
        fileName,
        counts: snapshot.counts,
        checksumSha256: snapshot.checksumSha256,
        missingOptionalTables: snapshot.missingOptionalTables,
        snapshotJson: jsonString,
      });
    }

    return NextResponse.json({ success: false, error: 'Unsupported backup action' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error?.message || 'Backup operation failed' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
