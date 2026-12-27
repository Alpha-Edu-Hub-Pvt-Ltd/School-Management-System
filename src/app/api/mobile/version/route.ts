import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
  const androidPackage = process.env.MOBILE_ANDROID_PACKAGE || 'in.alphaeduhub.mobile';
  return NextResponse.json(
    {
      success: true,
      android: {
        latestVersion: process.env.MOBILE_ANDROID_LATEST_VERSION || '3.1.0',
        minVersion: process.env.MOBILE_ANDROID_MIN_VERSION || '2.0.0',
        storeUrl: `https://play.google.com/store/apps/details?id=${androidPackage}`,
      },
      ios: {
        latestVersion: process.env.MOBILE_IOS_LATEST_VERSION || '3.1.0',
        minVersion: process.env.MOBILE_IOS_MIN_VERSION || '2.0.0',
        storeUrl: process.env.MOBILE_IOS_STORE_URL || null,
      },
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=60, s-maxage=300',
      },
    }
  );
}
