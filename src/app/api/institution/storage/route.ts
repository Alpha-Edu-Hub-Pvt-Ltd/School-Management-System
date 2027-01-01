import { NextResponse } from 'next/server';
import { query, getHttpErrorStatus } from '@/lib/db';
import { withCachedQuery } from '@/lib/cache';
import { requireInstitutionTenant } from '@/lib/auth/guards';
import { getInstitutionStorageUsage } from '@/lib/storage/usage';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  try {
    const auth = await requireInstitutionTenant(request, null, {
      allowAccountant: true,
      allowFinance: true,
      allowAdmissions: true,
      allowExamController: true,
      allowOperations: true,
    });
    if (!auth.ok) return auth.response;

    const { instId } = auth;
    const { searchParams } = new URL(request.url);
    const forceRefresh = searchParams.get('refresh') === '1';

    const cacheKey = `api_institution_storage_${instId}`;
    const { data: payload, hit } = await withCachedQuery(
      cacheKey,
      60,
      async () => {
        const instRows = await query<{ notes: unknown }>(
          'SELECT notes FROM institutions WHERE id = $1 LIMIT 1;',
          [instId]
        );
        const storage = await getInstitutionStorageUsage(instId, instRows[0]?.notes);
        return { success: true, storage };
      },
      { bypassCache: forceRefresh }
    );

    return NextResponse.json(payload, {
      headers: {
        'X-Cache': hit ? 'HIT' : 'MISS',
      },
    });
  } catch (error: any) {
    console.error('Error computing institution storage usage:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to load storage usage' },
      { status: getHttpErrorStatus(error) }
    );
  }
}
