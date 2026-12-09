import { NextResponse } from 'next/server';
import { getSessionFromCookies } from '@/lib/session';
import { ChangePasswordSchema } from '@/lib/validations/auth';
import { changePasswordAction } from '@/actions/auth';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const validation = ChangePasswordSchema.safeParse(await request.json().catch(() => null));
  if (!validation.success) {
    return NextResponse.json(
      { success: false, error: validation.error.issues[0].message },
      { status: 400 }
    );
  }

  if (!(await getSessionFromCookies())) {
    return NextResponse.json({ success: false, error: 'You must be signed in to change your password.' }, { status: 401 });
  }

  const result = await changePasswordAction(validation.data);
  return NextResponse.json(result, { status: result.success ? 200 : 400 });
}
