import { query, fallbackOnOptionalError } from '@/lib/db';

export type PushCategory = 'exam' | 'homework' | 'circular';

export interface DispatchPushParams {
  institutionId: string;
  title: string;
  body: string;
  category: PushCategory;
  targetRoles?: Array<'STUDENT' | 'TEACHER' | 'PARENT' | 'ADMIN'>;
  targetUserIds?: string[];
  route?: string;
  data?: Record<string, unknown>;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Strips HTML/Markdown/whitespace noise and truncates cleanly at a word boundary.
 */
export function cleanNotificationText(raw: unknown, maxLen = 140): string {
  const str = String(raw ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`~#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (str.length <= maxLen) return str;
  const sliced = str.slice(0, Math.max(1, maxLen - 1));
  const lastSpace = sliced.lastIndexOf(' ');
  const cut = lastSpace > maxLen * 0.55 ? sliced.slice(0, lastSpace) : sliced;
  return `${cut.replace(/[.,:;!?-]+$/, '')}…`;
}

/**
 * Formats a Date or YYYY-MM-DD string into a compact human date (e.g. "23 Dec").
 */
export function formatNotificationDate(value: unknown): string {
  if (!value) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return `${value.getDate()} ${MONTHS_SHORT[value.getMonth()]}`;
  }
  const str = String(value).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
  if (isoMatch) {
    const monthIdx = Number(isoMatch[2]) - 1;
    const day = Number(isoMatch[3]);
    if (monthIdx >= 0 && monthIdx < 12 && day >= 1 && day <= 31) {
      return `${day} ${MONTHS_SHORT[monthIdx]}`;
    }
  }
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getDate()} ${MONTHS_SHORT[parsed.getMonth()]}`;
  }
  return str;
}

/**
 * Formats a 24h time string (e.g. "09:30:00" or "14:00") into "9:30 AM" / "2:00 PM".
 */
export function formatNotificationTime(value: unknown): string {
  const str = String(value ?? '').trim();
  const match = /^(\d{1,2}):(\d{2})/.exec(str);
  if (!match) return str;
  const hour24 = Number(match[1]);
  const minute = match[2];
  if (Number.isNaN(hour24) || hour24 < 0 || hour24 > 23) return str;
  const period = hour24 >= 12 ? 'PM' : 'AM';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${period}`;
}

/**
 * Normalizes enum-style leave types ("SICK", "CASUAL_LEAVE") into clean title case ("Sick").
 */
export function formatNotificationLabel(value: unknown, fallback = 'Leave'): string {
  const str = String(value ?? '').trim();
  if (!str) return fallback;
  return str
    .replace(/[_-]+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

interface PushTokenRow {
  id: string;
  user_id: string;
  user_role: string;
  expo_push_token: string;
  exam_alerts: boolean | null;
  homework_alerts: boolean | null;
  circular_alerts: boolean | null;
}

function isExpoPushToken(token?: string | null): token is string {
  if (!token) return false;
  return (
    token.startsWith('ExponentPushToken[') ||
    token.startsWith('ExpoPushToken[')
  );
}

/**
 * Dispatches push notifications to eligible institutional devices via the Expo Push API,
 * respecting user alert preferences (`exam_alerts`, `homework_alerts`, `circular_alerts`)
 * and pruning invalid `DeviceNotRegistered` tokens.
 */
export async function dispatchInstitutionalPush(
  params: DispatchPushParams
): Promise<{ sent: number; skipped: number }> {
  try {
    if (!params.institutionId || !params.title.trim() || !params.body.trim()) {
      return { sent: 0, skipped: 0 };
    }

    const sqlParams: unknown[] = [params.institutionId];
    let sql = `
      SELECT id, user_id, user_role, expo_push_token, exam_alerts, homework_alerts, circular_alerts
      FROM user_push_tokens
      WHERE institution_id = $1
    `;

    if (params.targetRoles && params.targetRoles.length > 0) {
      const normalizedRoles = new Set(params.targetRoles.map((r) => r.toUpperCase()));
      if (normalizedRoles.has('TEACHER')) normalizedRoles.add('FACULTY');
      if (normalizedRoles.has('FACULTY')) normalizedRoles.add('TEACHER');
      sqlParams.push(Array.from(normalizedRoles));
      sql += ` AND UPPER(COALESCE(user_role, 'STUDENT')) = ANY($${sqlParams.length}::text[])`;
    }

    if (params.targetUserIds && params.targetUserIds.length > 0) {
      sqlParams.push(params.targetUserIds.map(String));
      sql += ` AND user_id::text = ANY($${sqlParams.length}::text[])`;
    }

    const rows = await query<PushTokenRow>(sql, sqlParams).catch(
      fallbackOnOptionalError<PushTokenRow[]>([])
    );

    if (rows.length === 0) {
      return { sent: 0, skipped: 0 };
    }

    const eligibleTokens: string[] = [];
    let skipped = 0;

    for (const row of rows) {
      if (!isExpoPushToken(row.expo_push_token)) {
        skipped++;
        continue;
      }
      if (params.category === 'exam' && row.exam_alerts === false) {
        skipped++;
        continue;
      }
      if (params.category === 'homework' && row.homework_alerts === false) {
        skipped++;
        continue;
      }
      if (params.category === 'circular' && row.circular_alerts === false) {
        skipped++;
        continue;
      }
      if (!eligibleTokens.includes(row.expo_push_token)) {
        eligibleTokens.push(row.expo_push_token);
      }
    }

    if (eligibleTokens.length === 0) {
      return { sent: 0, skipped };
    }

    const deadTokens: string[] = [];
    let sent = 0;

    const cleanTitle = cleanNotificationText(params.title, 65);
    const cleanBody = cleanNotificationText(params.body, 140);
    if (!cleanTitle || !cleanBody) {
      return { sent: 0, skipped: 0 };
    }
    const channelId =
      params.category === 'exam' ||
      params.category === 'homework' ||
      params.category === 'circular'
        ? params.category
        : 'default';

    // Expo Push API accepts up to 100 messages per batch
    for (let i = 0; i < eligibleTokens.length; i += 100) {
      const chunk = eligibleTokens.slice(i, i + 100);
      const messages = chunk.map((to) => ({
        to,
        sound: 'default',
        badge: 1,
        title: cleanTitle,
        body: cleanBody,
        data: {
          category: params.category,
          route: params.route || undefined,
          ...(params.data ?? {}),
        },
        channelId,
      }));

      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(messages),
      });

      if (!res.ok) continue;

      const json = (await res.json().catch(() => null)) as {
        data?: Array<{ status?: string; details?: { error?: string } }>;
      } | null;
      const tickets = Array.isArray(json?.data) ? json.data : [];

      chunk.forEach((tok, idx) => {
        const ticket = tickets[idx];
        if (ticket?.status === 'ok') {
          sent++;
        } else if (ticket?.details?.error === 'DeviceNotRegistered') {
          deadTokens.push(tok);
        }
      });
    }

    if (deadTokens.length > 0) {
      await query(
        `DELETE FROM user_push_tokens WHERE expo_push_token = ANY($1::text[]);`,
        [deadTokens]
      ).catch(() => {});
    }

    return { sent, skipped };
  } catch (err) {
    console.warn('[PushDispatch] Non-fatal error:', err);
    return { sent: 0, skipped: 0 };
  }
}

/**
 * Send a fee receipt confirmation push notification to the student.
 */
export async function dispatchFeeConfirmationPush({
  institutionId,
  studentId,
  amountPaid,
  receiptNumber,
}: {
  institutionId: string;
  studentId?: string | null;
  amountPaid: number;
  receiptNumber?: string | null;
}): Promise<void> {
  if (!institutionId || !studentId || !amountPaid) return;
  const formattedAmt = Number(amountPaid).toLocaleString('en-IN');
  const receiptSuffix = receiptNumber ? ` (${receiptNumber})` : '';
  await dispatchInstitutionalPush({
    institutionId,
    targetRoles: ['STUDENT'],
    targetUserIds: [studentId],
    category: 'circular',
    title: 'Fee Payment Received',
    body: `₹${formattedAmt} payment recorded${receiptSuffix}.`,
    route: '/(student)/fees',
    data: { receiptNumber: receiptNumber || undefined, amountPaid },
  }).catch(() => {});
}
