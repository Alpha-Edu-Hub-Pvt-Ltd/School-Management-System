import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';

import { GET as listTickets, POST as createTicket } from '@/app/api/institution/tickets/route';
import { GET as getTicket, PATCH as patchTicket } from '@/app/api/institution/tickets/[id]/route';
import { DatabaseUnavailableError } from '@/lib/db';
import { createSessionToken } from '@/lib/jwt';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const TENANT_B = '22222222-2222-4222-8222-222222222222';
const SUPER_ADMIN_ID = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const TEACHER_A = '33333333-3333-4333-8333-333333333333';
const FINANCE_A = '44444444-4444-4444-8444-444444444444';
const ADMISSIONS_A = '55555555-5555-4555-8555-555555555555';
const OPS_A = '66666666-6666-4666-8666-666666666666';
const STUDENT_A = '77777777-7777-4777-8777-777777777777';
const STUDENT_B = '88888888-8888-4888-8888-888888888888';
const TICKET_1 = '99999999-9999-4999-8999-999999999991';
const TICKET_ANON = '99999999-9999-4999-8999-999999999992';
const TICKET_CLOSED = '99999999-9999-4999-8999-999999999993';
const TICKET_TENANT_B = '99999999-9999-4999-8999-999999999994';
const MSG_ID_SEED = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb';

interface TicketRow {
  id: string;
  institution_id: string;
  ticket_number: string;
  reporter_type: string;
  reporter_id: string;
  reporter_name: string | null;
  reporter_code: string | null;
  student_id: string | null;
  class_id: string | null;
  homeroom_teacher_id: string | null;
  category: string;
  priority: string;
  assigned_department_role: string;
  target_department_role: string;
  assigned_staff_id: string | null;
  is_anonymous: boolean;
  forwarded_by_teacher: boolean;
  forwarded_at: string | null;
  subject: string;
  description: string;
  attachment_key: string | null;
  status: string;
  sla_due_at: string;
  resolved_at: string | null;
  rating: number | null;
  rating_feedback: string | null;
  created_at: string;
  updated_at: string;
}

interface MessageRow {
  id: string;
  ticket_id: string;
  institution_id: string;
  sender_role: string;
  sender_id: string | null;
  sender_name: string | null;
  body: string;
  attachment_key: string | null;
  is_internal_note: boolean;
  created_at: string;
}

async function makeReq(
  url: string,
  opts: {
    method?: string;
    role: string;
    sub: string;
    tenantId: string | null;
    body?: any;
    cookie?: string;
    headers?: Record<string, string>;
  }
) {
  const token = await createSessionToken(
    {
      sub: opts.sub,
      tenantId: opts.tenantId,
      role: opts.role as any,
      email: `${opts.role.toLowerCase()}@test.local`,
      mustChangePassword: false,
    },
    '1h'
  );
  return new Request(url, {
    method: opts.method || 'GET',
    headers: {
      cookie: `session_token=${token}${opts.cookie ? `; ${opts.cookie}` : ''}`,
      'content-type': 'application/json',
      ...(opts.headers || {}),
    },
    ...(opts.body !== undefined ? { body: JSON.stringify(opts.body) } : {}),
  });
}

function installMockPool(
  t: TestContext,
  state: {
    tickets: TicketRow[];
    messages: MessageRow[];
    students?: Array<{ id: string; institution_id: string; full_name: string; student_code: string; class_id: string | null; homeroom_teacher_id: string | null; deleted_at: string | null }>;
    auditLogs?: Array<{ action: string; entity_id: string | null; details: string }>;
    failMessageInsert?: boolean;
    failTicketQuery?: Error | null;
  }
) {
  const previous = globalThis.__supabaseDbPool;
  const txEvents: string[] = [];
  const recordedQueries: Array<{ sql: string; params: unknown[] }> = [];
  let msgSeq = 1;
  const auditLogs = state.auditLogs ?? [];

  const handleQuery = async (
    sql: string,
    params: unknown[] = [],
    workingTickets: TicketRow[],
    workingMessages: MessageRow[]
  ): Promise<{ rows: any[] }> => {
    const norm = sql.replace(/\s+/g, ' ').trim();
    recordedQueries.push({ sql: norm, params });

    // Account status checks
    const statusRel =
      /^SELECT (?:s\.)?status(?:,\s*i\.status AS inst_status)? FROM (institutions|institutional_students|institutional_staff)\b/i.exec(
        norm
      )?.[1]?.toLowerCase();
    if (statusRel) {
      return { rows: [{ status: 'active', inst_status: 'active' }] };
    }

    if (/SELECT id, name, slug, nickname, domain, status FROM institutions WHERE id = \$1/i.test(norm)) {
      const id = String(params[0] ?? '');
      if (![TENANT_A, TENANT_B].includes(id)) return { rows: [] };
      return { rows: [{ id, name: 'Campus', slug: 'campus', nickname: null, domain: null, status: 'active' }] };
    }

    if (/INSERT INTO audit_logs/i.test(norm)) {
      auditLogs.push({
        action: String(params[3] ?? ''),
        entity_id: params[5] ? String(params[5]) : null,
        details: String(params[6] ?? ''),
      });
      return { rows: [] };
    }

    if (/FROM institutional_students s/i.test(norm)) {
      const [studentId, instId] = params.map(String);
      const stu = state.students?.find(
        (s) => s.id === studentId && s.institution_id === instId && s.deleted_at === null
      );
      return { rows: stu ? [stu] : [] };
    }

    if (/FROM institutional_staff WHERE id = \$1/i.test(norm)) {
      return { rows: [{ full_name: 'Teacher A', staff_code: 'TCH-01' }] };
    }

    if (/next_seq FROM institutional_tickets/i.test(norm)) {
      return { rows: [{ next_seq: workingTickets.length + 1 }] };
    }

    // Ticket list SELECT
    if (/SELECT t\.\*, c\.class_grade/i.test(norm) && !/WHERE t\.id = \$1/i.test(norm)) {
      if (state.failTicketQuery) throw state.failTicketQuery;
      const instId = String(params[0] ?? '');
      const includeInternal = Boolean(params[params.length - 1]);
      let rows = workingTickets.filter((row) => row.institution_id === instId);
      if (/t\.assigned_department_role = 'FINANCE'/i.test(norm)) {
        rows = rows.filter((r) => r.assigned_department_role === 'FINANCE');
      }
      if (/t\.homeroom_teacher_id = \$2/i.test(norm)) {
        const uid = String(params[1] ?? '');
        rows = rows.filter(
          (r) =>
            (r.homeroom_teacher_id === uid && !r.is_anonymous && r.category !== 'SAFETY') ||
            r.assigned_staff_id === uid ||
            r.reporter_id === uid
        );
      }
      if (/t\.reporter_id = \$2 OR t\.student_id = \$2/i.test(norm)) {
        const uid = String(params[1] ?? '');
        rows = rows.filter((r) => r.reporter_id === uid || r.student_id === uid);
      }
      const statusMatch = /t\.status = \$(\d+)/i.exec(norm);
      if (statusMatch) {
        const statusVal = String(params[Number(statusMatch[1]) - 1] ?? '');
        rows = rows.filter((r) => r.status === statusVal);
      }
      const catMatch = /t\.category = \$(\d+)/i.exec(norm);
      if (catMatch) {
        const catVal = String(params[Number(catMatch[1]) - 1] ?? '');
        rows = rows.filter((r) => r.category === catVal);
      }
      return {
        rows: rows.map((r) => ({
          ...r,
          message_count: workingMessages.filter(
            (m) => m.ticket_id === r.id && (includeInternal || !m.is_internal_note)
          ).length,
        })),
      };
    }

    // Ticket detail SELECT
    if (/SELECT t\.\*, c\.class_grade/i.test(norm) && /WHERE t\.id = \$1 AND t\.institution_id = \$2/i.test(norm)) {
      const [id, instId] = params.map(String);
      const found = workingTickets.find((r) => r.id === id && r.institution_id === instId);
      return { rows: found ? [{ ...found }] : [] };
    }

    // Ticket lock SELECT FOR UPDATE
    if (/SELECT \* FROM institutional_tickets WHERE id = \$1 AND institution_id = \$2 FOR UPDATE/i.test(norm)) {
      const [id, instId] = params.map(String);
      const found = workingTickets.find((r) => r.id === id && r.institution_id === instId);
      return { rows: found ? [{ ...found }] : [] };
    }

    // Messages list SELECT
    if (/SELECT \* FROM institutional_ticket_messages WHERE ticket_id = \$1 AND institution_id = \$2/i.test(norm) && !/INTERVAL/i.test(norm)) {
      const [ticketId, instId] = [String(params[0]), String(params[1])];
      const includeInternal = Boolean(params[2]);
      const msgs = workingMessages.filter(
        (m) =>
          m.ticket_id === ticketId &&
          m.institution_id === instId &&
          (includeInternal || !m.is_internal_note)
      );
      return { rows: msgs.map((m) => ({ ...m })) };
    }

    // Dedup check SELECT
    if (/FROM institutional_ticket_messages.*INTERVAL '10 seconds'/i.test(norm)) {
      const [ticketId, instId, senderRole, senderId, isInternal, body] = params;
      const found = workingMessages.find(
        (m) =>
          m.ticket_id === String(ticketId) &&
          m.institution_id === String(instId) &&
          m.sender_role === String(senderRole) &&
          (m.sender_id ?? null) === (senderId ?? null) &&
          m.is_internal_note === Boolean(isInternal) &&
          m.body === String(body)
      );
      return { rows: found ? [{ ...found }] : [] };
    }

    // Ticket INSERT
    if (/INSERT INTO institutional_tickets/i.test(norm)) {
      const row: TicketRow = {
        id: `cccccccc-cccc-4ccc-8ccc-${String(workingTickets.length + 1).padStart(12, '0')}`,
        institution_id: String(params[0]),
        ticket_number: String(params[1]),
        reporter_type: String(params[2]),
        reporter_id: String(params[3]),
        reporter_name: params[4] ? String(params[4]) : null,
        reporter_code: params[5] ? String(params[5]) : null,
        student_id: params[6] ? String(params[6]) : null,
        class_id: params[7] ? String(params[7]) : null,
        homeroom_teacher_id: params[8] ? String(params[8]) : null,
        category: String(params[9]),
        priority: String(params[10]),
        assigned_department_role: String(params[11]),
        target_department_role: String(params[12]),
        assigned_staff_id: params[13] ? String(params[13]) : null,
        is_anonymous: Boolean(params[14]),
        forwarded_by_teacher: false,
        forwarded_at: null,
        subject: String(params[15]),
        description: String(params[16]),
        attachment_key: params[17] ? String(params[17]) : null,
        status: 'OPEN',
        sla_due_at: String(params[18]),
        resolved_at: null,
        rating: null,
        rating_feedback: null,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      workingTickets.push(row);
      return { rows: [{ ...row }] };
    }

    // Ticket forward UPDATE
    if (/UPDATE institutional_tickets SET assigned_department_role = \$1/i.test(norm)) {
      const [nextDept, id, instId] = params.map(String);
      const tRow = workingTickets.find(
        (r) =>
          r.id === id &&
          r.institution_id === instId &&
          r.assigned_department_role !== nextDept &&
          r.status !== 'RESOLVED' &&
          r.status !== 'CLOSED'
      );
      if (!tRow) return { rows: [] };
      tRow.assigned_department_role = nextDept;
      tRow.assigned_staff_id = null;
      tRow.forwarded_by_teacher = true;
      tRow.forwarded_at = new Date().toISOString();
      tRow.status = 'FORWARDED';
      tRow.updated_at = new Date().toISOString();
      return { rows: [{ ...tRow }] };
    }

    // Ticket rate UPDATE
    if (/UPDATE institutional_tickets SET rating = \$1/i.test(norm)) {
      const rating = Number(params[0]);
      const feedback = params[1] ? String(params[1]) : null;
      const id = String(params[2]);
      const instId = String(params[3]);
      const tRow = workingTickets.find((r) => r.id === id && r.institution_id === instId);
      if (!tRow) return { rows: [] };
      tRow.rating = rating;
      tRow.rating_feedback = feedback;
      tRow.status = 'CLOSED';
      tRow.updated_at = new Date().toISOString();
      return { rows: [{ ...tRow }] };
    }

    // Ticket status UPDATE
    if (/UPDATE institutional_tickets SET status = \$1::varchar/i.test(norm)) {
      const nextStatus = String(params[0]);
      const id = String(params[1]);
      const instId = String(params[2]);
      const tRow = workingTickets.find((r) => r.id === id && r.institution_id === instId);
      if (!tRow) return { rows: [] };
      tRow.status = nextStatus;
      tRow.resolved_at =
        nextStatus === 'RESOLVED' || nextStatus === 'CLOSED'
          ? tRow.resolved_at ?? new Date().toISOString()
          : null;
      tRow.updated_at = new Date().toISOString();
      return { rows: [{ ...tRow }] };
    }

    // Message INSERT
    if (/INSERT INTO institutional_ticket_messages/i.test(norm)) {
      if (state.failMessageInsert) {
        throw new Error('SECRET_SQL_ERROR: constraint failed on internal_table_xyz');
      }
      const isSystemRouter = /VALUES \(\$1, \$2, 'SYSTEM', \$3, 'RMS Router'/i.test(norm);
      const isAuditSystem = /VALUES \(\$1, \$2, 'SYSTEM', \$3, 'Audit Log'/i.test(norm);
      const msg: MessageRow = isSystemRouter
        ? {
            id: `${MSG_ID_SEED}${String(msgSeq++).slice(-1)}`,
            ticket_id: String(params[0]),
            institution_id: String(params[1]),
            sender_role: 'SYSTEM',
            sender_id: params[2] ? String(params[2]) : null,
            sender_name: 'RMS Router',
            body: String(params[3]),
            attachment_key: null,
            is_internal_note: false,
            created_at: new Date().toISOString(),
          }
        : isAuditSystem
        ? {
            id: `${MSG_ID_SEED}${String(msgSeq++).slice(-1)}`,
            ticket_id: String(params[0]),
            institution_id: String(params[1]),
            sender_role: 'SYSTEM',
            sender_id: params[2] ? String(params[2]) : null,
            sender_name: 'Audit Log',
            body: String(params[3]),
            attachment_key: null,
            is_internal_note: false,
            created_at: new Date().toISOString(),
          }
        : {
            id: `${MSG_ID_SEED}${String(msgSeq++).slice(-1)}`,
            ticket_id: String(params[0]),
            institution_id: String(params[1]),
            sender_role: String(params[2]),
            sender_id: params[3] ? String(params[3]) : null,
            sender_name: params[4] ? String(params[4]) : null,
            body: String(params[5]),
            attachment_key: null,
            is_internal_note: Boolean(params[6]),
            created_at: new Date().toISOString(),
          };
      workingMessages.push(msg);
      return { rows: [{ ...msg }] };
    }

    throw new Error(`Unexpected mock SQL: ${norm}`);
  };

  globalThis.__supabaseDbPool = {
    async query(sql: string, params: unknown[] = []) {
      return handleQuery(sql, params, state.tickets, state.messages);
    },
    async connect() {
      let stagedTickets: TicketRow[] | null = null;
      let stagedMessages: MessageRow[] | null = null;
      let inTx = false;
      return {
        async query(sql: string, params: unknown[] = []) {
          const upper = sql.trim().toUpperCase();
          if (upper === 'BEGIN') {
            inTx = true;
            stagedTickets = state.tickets.map((r) => ({ ...r }));
            stagedMessages = state.messages.map((m) => ({ ...m }));
            txEvents.push('BEGIN');
            return { rows: [] };
          }
          if (upper === 'COMMIT') {
            if (stagedTickets) {
              state.tickets.length = 0;
              state.tickets.push(...stagedTickets);
            }
            if (stagedMessages) {
              state.messages.length = 0;
              state.messages.push(...stagedMessages);
            }
            inTx = false;
            stagedTickets = null;
            stagedMessages = null;
            txEvents.push('COMMIT');
            return { rows: [] };
          }
          if (upper === 'ROLLBACK') {
            inTx = false;
            stagedTickets = null;
            stagedMessages = null;
            txEvents.push('ROLLBACK');
            return { rows: [] };
          }
          return handleQuery(
            sql,
            params,
            inTx && stagedTickets ? stagedTickets : state.tickets,
            inTx && stagedMessages ? stagedMessages : state.messages
          );
        },
        release() {},
      };
    },
  };

  t.after(() => {
    globalThis.__supabaseDbPool = previous;
  });

  return { txEvents, recordedQueries, auditLogs };
}

function seedTickets(): TicketRow[] {
  const now = new Date().toISOString();
  return [
    {
      id: TICKET_1,
      institution_id: TENANT_A,
      ticket_number: 'TKT-2027-0001',
      reporter_type: 'STUDENT',
      reporter_id: STUDENT_A,
      reporter_name: 'Aarav Sharma',
      reporter_code: 'STU-101',
      student_id: STUDENT_A,
      class_id: null,
      homeroom_teacher_id: TEACHER_A,
      category: 'FEES',
      priority: 'HIGH',
      assigned_department_role: 'HOMEROOM',
      target_department_role: 'FINANCE',
      assigned_staff_id: TEACHER_A,
      is_anonymous: false,
      forwarded_by_teacher: false,
      forwarded_at: null,
      subject: 'Fee receipt discrepancy',
      description: 'Paid twice via UPI',
      attachment_key: null,
      status: 'OPEN',
      sla_due_at: now,
      resolved_at: null,
      rating: null,
      rating_feedback: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: TICKET_ANON,
      institution_id: TENANT_A,
      ticket_number: 'TKT-2027-0002',
      reporter_type: 'STUDENT',
      reporter_id: STUDENT_A,
      reporter_name: 'Anonymous',
      reporter_code: 'HIDDEN',
      student_id: STUDENT_A,
      class_id: null,
      homeroom_teacher_id: null,
      category: 'SAFETY',
      priority: 'URGENT',
      assigned_department_role: 'ADMIN',
      target_department_role: 'ADMIN',
      assigned_staff_id: null,
      is_anonymous: true,
      forwarded_by_teacher: false,
      forwarded_at: null,
      subject: 'Safety report near gate',
      description: 'Streetlight broken',
      attachment_key: null,
      status: 'OPEN',
      sla_due_at: now,
      resolved_at: null,
      rating: null,
      rating_feedback: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: TICKET_CLOSED,
      institution_id: TENANT_A,
      ticket_number: 'TKT-2027-0003',
      reporter_type: 'STUDENT',
      reporter_id: STUDENT_A,
      reporter_name: 'Aarav Sharma',
      reporter_code: 'STU-101',
      student_id: STUDENT_A,
      class_id: null,
      homeroom_teacher_id: null,
      category: 'EXAMS',
      priority: 'NORMAL',
      assigned_department_role: 'EXAM_CONTROLLER',
      target_department_role: 'EXAM_CONTROLLER',
      assigned_staff_id: null,
      is_anonymous: false,
      forwarded_by_teacher: false,
      forwarded_at: null,
      subject: 'Marksheet typo',
      description: 'Resolved issue',
      attachment_key: null,
      status: 'CLOSED',
      sla_due_at: now,
      resolved_at: now,
      rating: 5,
      rating_feedback: 'Quick fix',
      created_at: now,
      updated_at: now,
    },
    {
      id: TICKET_TENANT_B,
      institution_id: TENANT_B,
      ticket_number: 'TKT-2027-0001',
      reporter_type: 'STUDENT',
      reporter_id: STUDENT_B,
      reporter_name: 'Other School Student',
      reporter_code: 'B-01',
      student_id: STUDENT_B,
      class_id: null,
      homeroom_teacher_id: null,
      category: 'FEES',
      priority: 'NORMAL',
      assigned_department_role: 'FINANCE',
      target_department_role: 'FINANCE',
      assigned_staff_id: null,
      is_anonymous: false,
      forwarded_by_teacher: false,
      forwarded_at: null,
      subject: 'Tenant B ticket',
      description: 'Private to B',
      attachment_key: null,
      status: 'OPEN',
      sla_due_at: now,
      resolved_at: null,
      rating: null,
      rating_feedback: null,
      created_at: now,
      updated_at: now,
    },
  ];
}

test('Super Admin (tenantId: null) can list, inspect, update status, reopen closed with audit, forward, and reply transactionally', async (t) => {
  const state = { tickets: seedTickets(), messages: [] as MessageRow[], auditLogs: [] as any[] };
  const { txEvents, auditLogs } = installMockPool(t, state);

  // List via switched cookie
  const listRes = await listTickets(
    await makeReq('http://localhost:3000/api/institution/tickets', {
      role: 'SUPER_ADMIN',
      sub: SUPER_ADMIN_ID,
      tenantId: null,
      cookie: `alpha_active_institution_id=${TENANT_A}`,
    })
  );
  assert.equal(listRes.status, 200);
  assert.equal(listRes.headers.get('Cache-Control'), 'no-store');
  const listBody = await listRes.json();
  assert.equal(listBody.tickets.length, 3);

  // Load thread via query param
  const getRes = await getTicket(
    await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_1}?institutionId=${TENANT_A}`, {
      role: 'SUPER_ADMIN',
      sub: SUPER_ADMIN_ID,
      tenantId: null,
    }),
    { params: Promise.resolve({ id: TICKET_1 }) }
  );
  assert.equal(getRes.status, 200);
  assert.equal(getRes.headers.get('Cache-Control'), 'no-store');

  // Reply with non-UUID super admin sub -> succeeds with sender_id null
  const replyRes = await patchTicket(
    await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_1}?institutionId=${TENANT_A}`, {
      method: 'PATCH',
      role: 'SUPER_ADMIN',
      sub: 'legacy-super-admin-id',
      tenantId: null,
      body: { action: 'reply', body: 'Investigating receipt #42' },
    }),
    { params: Promise.resolve({ id: TICKET_1 }) }
  );
  assert.equal(replyRes.status, 200);
  const replyBody = await replyRes.json();
  assert.equal(replyBody.ticket.status, 'IN_REVIEW');
  assert.equal(replyBody.message.body, 'Investigating receipt #42');
  assert.equal(replyBody.message.sender_id, null);
  assert.equal(replyBody.deduplicated, false);

  // Duplicate retry of same reply -> deduplicated, no second message row inserted
  const dupRes = await patchTicket(
    await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_1}?institutionId=${TENANT_A}`, {
      method: 'PATCH',
      role: 'SUPER_ADMIN',
      sub: 'legacy-super-admin-id',
      tenantId: null,
      body: { action: 'reply', body: 'Investigating receipt #42' },
    }),
    { params: Promise.resolve({ id: TICKET_1 }) }
  );
  assert.equal(dupRes.status, 200);
  assert.equal((await dupRes.json()).deduplicated, true);
  assert.equal(state.messages.filter((m) => m.ticket_id === TICKET_1).length, 1);

  // Forward ticket HOMEROOM -> FINANCE
  const fwdRes = await patchTicket(
    await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_1}?institutionId=${TENANT_A}`, {
      method: 'PATCH',
      role: 'SUPER_ADMIN',
      sub: SUPER_ADMIN_ID,
      tenantId: null,
      body: { action: 'forward', note: 'Please verify bank UTR' },
    }),
    { params: Promise.resolve({ id: TICKET_1 }) }
  );
  assert.equal(fwdRes.status, 200);
  const fwdBody = await fwdRes.json();
  assert.equal(fwdBody.ticket.assigned_department_role, 'FINANCE');
  assert.equal(fwdBody.ticket.assigned_staff_id, null);
  assert.equal(fwdBody.ticket.status, 'FORWARDED');
  assert.match(fwdBody.message.body, /Please verify bank UTR/);

  // Re-forwarding same ticket to FINANCE -> 409
  const reFwdRes = await patchTicket(
    await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_1}?institutionId=${TENANT_A}`, {
      method: 'PATCH',
      role: 'SUPER_ADMIN',
      sub: SUPER_ADMIN_ID,
      tenantId: null,
      body: { action: 'forward' },
    }),
    { params: Promise.resolve({ id: TICKET_1 }) }
  );
  assert.equal(reFwdRes.status, 409);

  // Reopening CLOSED ticket creates SYSTEM audit message + audit_logs entry
  const reopenRes = await patchTicket(
    await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_CLOSED}?institutionId=${TENANT_A}`, {
      method: 'PATCH',
      role: 'SUPER_ADMIN',
      sub: SUPER_ADMIN_ID,
      tenantId: null,
      body: { action: 'status', status: 'REOPENED', note: 'Parent requested re-check' },
    }),
    { params: Promise.resolve({ id: TICKET_CLOSED }) }
  );
  assert.equal(reopenRes.status, 200);
  const reopenBody = await reopenRes.json();
  assert.equal(reopenBody.ticket.status, 'REOPENED');
  assert.match(reopenBody.message.body, /Ticket reopened/);
  assert.ok(auditLogs.some((l) => l.action === 'TICKET_REOPENED' && l.entity_id === TICKET_CLOSED));
  assert.ok(auditLogs.some((l) => l.action === 'TICKET_FORWARDED' && l.entity_id === TICKET_1));
  assert.ok(txEvents.includes('BEGIN') && txEvents.includes('COMMIT'));
});

test('GET /api/institution/tickets aligns SQL parameters correctly for faculty, student, and filters', async (t) => {
  const state = {
    tickets: seedTickets(),
    messages: [
      {
        id: 'm1',
        ticket_id: TICKET_1,
        institution_id: TENANT_A,
        sender_role: 'ADMIN',
        sender_id: SUPER_ADMIN_ID,
        sender_name: 'Admin',
        body: 'Internal note',
        attachment_key: null,
        is_internal_note: true,
        created_at: new Date().toISOString(),
      },
      {
        id: 'm2',
        ticket_id: TICKET_1,
        institution_id: TENANT_A,
        sender_role: 'ADMIN',
        sender_id: SUPER_ADMIN_ID,
        sender_name: 'Admin',
        body: 'Public reply',
        attachment_key: null,
        is_internal_note: false,
        created_at: new Date().toISOString(),
      },
    ],
  };
  const { recordedQueries } = installMockPool(t, state);

  // Faculty filtered by status=OPEN&category=FEES sees TICKET_1 (not anonymous SAFETY) with 2 messages
  const facRes = await listTickets(
    await makeReq('http://localhost:3000/api/institution/tickets?status=OPEN&category=FEES', {
      role: 'TEACHER',
      sub: TEACHER_A,
      tenantId: TENANT_A,
    })
  );
  assert.equal(facRes.status, 200);
  const facBody = await facRes.json();
  assert.deepEqual(facBody.tickets.map((x: any) => x.id), [TICKET_1]);
  assert.equal(facBody.tickets[0].message_count, 2);

  // Check placeholder alignment: [TENANT_A, TEACHER_A, 'OPEN', 'FEES', true]
  const facQuery = recordedQueries.find((q) => /SELECT t\.\*, c\.class_grade/i.test(q.sql));
  assert.ok(facQuery);
  assert.deepEqual(facQuery.params, [TENANT_A, TEACHER_A, 'OPEN', 'FEES', true]);

  // Student sees only own tickets, internal note excluded from message_count
  const stuRes = await listTickets(
    await makeReq('http://localhost:3000/api/institution/tickets?status=OPEN', {
      role: 'STUDENT',
      sub: STUDENT_A,
      tenantId: TENANT_A,
    })
  );
  assert.equal(stuRes.status, 200);
  const stuBody = await stuRes.json();
  const t1 = stuBody.tickets.find((x: any) => x.id === TICKET_1);
  assert.equal(t1.message_count, 1);
});

test('Transaction rollback prevents partial writes and hides raw database errors on failure', async (t) => {
  const state = { tickets: seedTickets(), messages: [] as MessageRow[], failMessageInsert: true };
  const { txEvents } = installMockPool(t, state);

  const res = await patchTicket(
    await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_1}`, {
      method: 'PATCH',
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: { action: 'forward', note: 'Fail insert' },
    }),
    { params: Promise.resolve({ id: TICKET_1 }) }
  );
  assert.equal(res.status, 500);
  const body = await res.json();
  assert.equal(body.success, false);
  assert.doesNotMatch(String(body.error), /SECRET_SQL_ERROR|internal_table_xyz/i);
  assert.ok(txEvents.includes('ROLLBACK'));
  // Ticket remains un-forwarded after rollback
  assert.equal(state.tickets.find((x) => x.id === TICKET_1)?.assigned_department_role, 'HOMEROOM');
  assert.equal(state.messages.length, 0);
});

test('Invalid reply status is rejected before inserting message; DB outage returns 503', async (t) => {
  const state = { tickets: seedTickets(), messages: [] as MessageRow[], failTicketQuery: null as Error | null };
  installMockPool(t, state);

  const badStatusRes = await patchTicket(
    await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_1}`, {
      method: 'PATCH',
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
      body: { action: 'reply', body: 'Hello', status: 'BOGUS_STATUS' },
    }),
    { params: Promise.resolve({ id: TICKET_1 }) }
  );
  assert.equal(badStatusRes.status, 400);
  assert.equal(state.messages.length, 0);

  state.failTicketQuery = new DatabaseUnavailableError('DB offline');
  const outageRes = await listTickets(
    await makeReq('http://localhost:3000/api/institution/tickets', {
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
    })
  );
  assert.equal(outageRes.status, 503);
  const outageBody = await outageRes.json();
  assert.equal(outageBody.error, 'Database service is temporarily unavailable.');
});

test('Anonymous reporter identity is masked in list, thread, and message metadata for non-owners; student anonymous replies store null sender_id', async (t) => {
  const state = {
    tickets: seedTickets(),
    messages: [
      {
        id: 'ms1',
        ticket_id: TICKET_ANON,
        institution_id: TENANT_A,
        sender_role: 'SYSTEM',
        sender_id: STUDENT_A,
        sender_name: 'RMS Router',
        body: 'Auto-routed',
        attachment_key: null,
        is_internal_note: false,
        created_at: new Date().toISOString(),
      },
    ],
  };
  installMockPool(t, state);

  // Student posts anonymous follow-up -> stored with sender_id null and sender_name Anonymous
  const stuReply = await patchTicket(
    await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_ANON}`, {
      method: 'PATCH',
      role: 'STUDENT',
      sub: STUDENT_A,
      tenantId: TENANT_A,
      body: { action: 'reply', body: 'Still dark near east gate', is_internal_note: true },
    }),
    { params: Promise.resolve({ id: TICKET_ANON }) }
  );
  assert.equal(stuReply.status, 200);
  const storedReply = state.messages.find((m) => m.body === 'Still dark near east gate');
  assert.ok(storedReply);
  assert.equal(storedReply.sender_id, null);
  assert.equal(storedReply.sender_name, 'Anonymous');
  assert.equal(storedReply.is_internal_note, false);

  // Admin inspects anonymous ticket -> reporter_id, student_id, name, code, and message sender_id all masked
  const adminGet = await getTicket(
    await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_ANON}`, {
      role: 'ADMIN',
      sub: TENANT_A,
      tenantId: TENANT_A,
    }),
    { params: Promise.resolve({ id: TICKET_ANON }) }
  );
  assert.equal(adminGet.status, 200);
  const adminBody = await adminGet.json();
  assert.equal(adminBody.ticket.reporter_name, 'Anonymous');
  assert.equal(adminBody.ticket.reporter_code, 'HIDDEN');
  assert.equal(adminBody.ticket.reporter_id, null);
  assert.equal(adminBody.ticket.student_id, null);
  for (const m of adminBody.messages) {
    assert.equal(m.sender_id, null);
  }
});

test('Security & RBAC: blocks unauthenticated, disallowed roles, cross-tenant spoofing, non-owner ratings, forwarding closed tickets, non-admin reopens, and invalid student_id', async (t) => {
  const state = { tickets: seedTickets(), messages: [] as MessageRow[], students: [] };
  installMockPool(t, state);

  // Unauthenticated -> 401
  assert.equal((await listTickets(new Request('http://localhost:3000/api/institution/tickets'))).status, 401);
  assert.equal(
    (await getTicket(new Request(`http://localhost:3000/api/institution/tickets/${TICKET_1}`), { params: Promise.resolve({ id: TICKET_1 }) })).status,
    401
  );

  // Disallowed roles -> 403
  assert.equal(
    (await listTickets(await makeReq('http://localhost:3000/api/institution/tickets', { role: 'ADMISSIONS', sub: ADMISSIONS_A, tenantId: TENANT_A }))).status,
    403
  );

  // Cross-tenant spoofing -> 403
  assert.equal(
    (await getTicket(
      await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_1}?institutionId=${TENANT_B}`, { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }),
      { params: Promise.resolve({ id: TICKET_1 }) }
    )).status,
    403
  );

  // Cross-tenant ticket ID -> 404
  assert.equal(
    (await getTicket(
      await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_TENANT_B}`, { role: 'ADMIN', sub: TENANT_A, tenantId: TENANT_A }),
      { params: Promise.resolve({ id: TICKET_TENANT_B }) }
    )).status,
    404
  );

  // Faculty & Operations cannot access anonymous SAFETY ticket -> 403
  assert.equal(
    (await getTicket(
      await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_ANON}`, { role: 'TEACHER', sub: TEACHER_A, tenantId: TENANT_A }),
      { params: Promise.resolve({ id: TICKET_ANON }) }
    )).status,
    403
  );
  assert.equal(
    (await getTicket(
      await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_ANON}`, { role: 'OPERATIONS', sub: OPS_A, tenantId: TENANT_A }),
      { params: Promise.resolve({ id: TICKET_ANON }) }
    )).status,
    403
  );

  // Admin cannot submit rating on student's CLOSED ticket -> 403
  assert.equal(
    (await patchTicket(
      await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_CLOSED}`, {
        method: 'PATCH',
        role: 'ADMIN',
        sub: TENANT_A,
        tenantId: TENANT_A,
        body: { action: 'rate', rating: 5 },
      }),
      { params: Promise.resolve({ id: TICKET_CLOSED }) }
    )).status,
    403
  );

  // Owner student CAN rate CLOSED ticket -> 200
  assert.equal(
    (await patchTicket(
      await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_CLOSED}`, {
        method: 'PATCH',
        role: 'STUDENT',
        sub: STUDENT_A,
        tenantId: TENANT_A,
        body: { action: 'rate', rating: 4, rating_feedback: 'Satisfied' },
      }),
      { params: Promise.resolve({ id: TICKET_CLOSED }) }
    )).status,
    200
  );

  // Forwarding CLOSED ticket is blocked -> 409
  assert.equal(
    (await patchTicket(
      await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_CLOSED}`, {
        method: 'PATCH',
        role: 'ADMIN',
        sub: TENANT_A,
        tenantId: TENANT_A,
        body: { action: 'forward' },
      }),
      { params: Promise.resolve({ id: TICKET_CLOSED }) }
    )).status,
    409
  );

  // Non-admin (FINANCE / FACULTY) cannot reopen CLOSED ticket -> 403
  state.tickets.find((x) => x.id === TICKET_CLOSED)!.assigned_department_role = 'FINANCE';
  assert.equal(
    (await patchTicket(
      await makeReq(`http://localhost:3000/api/institution/tickets/${TICKET_CLOSED}`, {
        method: 'PATCH',
        role: 'FINANCE',
        sub: FINANCE_A,
        tenantId: TENANT_A,
        body: { action: 'status', status: 'REOPENED' },
      }),
      { params: Promise.resolve({ id: TICKET_CLOSED }) }
    )).status,
    403
  );

  // POST with foreign / nonexistent student_id -> 404
  assert.equal(
    (await createTicket(
      await makeReq('http://localhost:3000/api/institution/tickets', {
        method: 'POST',
        role: 'ADMIN',
        sub: TENANT_A,
        tenantId: TENANT_A,
        body: { subject: 'Test', description: 'Desc', student_id: STUDENT_B },
      })
    )).status,
    404
  );
});
