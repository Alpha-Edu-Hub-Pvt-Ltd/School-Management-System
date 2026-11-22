import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  return NextResponse.json(
    {
      success: false,
      error: 'Direct role switching is disabled. Please sign in with your credentials on the login page.',
    },
    { status: 403 }
  );
}

