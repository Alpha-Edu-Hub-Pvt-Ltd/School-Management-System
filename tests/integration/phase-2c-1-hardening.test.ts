import test from 'node:test';
import assert from 'node:assert/strict';

import { createSessionToken } from '@/lib/jwt';
import { GET as getStudentRank } from '@/app/api/student/examinations/rank/route';
import { GET as getStudentAssignments } from '@/app/api/student/assignments/route';
import { POST as postStudentAssignmentSubmit } from '@/app/api/student/assignments/[id]/submit/route';

const TENANT_A = '11111111-1111-4111-8111-111111111111';
const STUDENT_A = '55555555-5555-4555-8555-555555555555';
const STUDENT_B = '66666666-6666-4666-8666-666666666666';
const EXAM_A = '77777777-7777-4777-8777-777777777777';
const ASG_ACTIVE = '88888888-8888-4888-8888-888888888888';
const ASG_SUBMITTED = '99999999-9999-4999-8999-999999999999';

async function makeAuthedRequest(
  url: string,
  opts: { method?: string; role: 'STUDENT' | 'ACCOUNTANT'; sub: string; tenantId: string; body?: unknown }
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
    headers: { cookie: `session_token=${token}`, 'content-type': 'application/json' },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
}

test('Task 2: GET /api/student/examinations/rank computes rank server-side without exposing peer marks', async (t) => {
  const previous = globalThis.__supabaseDbPool;
  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/^SELECT s\.status/i.test(normalized) && /FROM institutional_students/i.test(normalized)) {
        return { rows: params[0] === STUDENT_A ? [{ status: 'active', inst_status: 'active' }] : [] };
      }
      if (/SELECT class_grade, section FROM institutional_students/i.test(normalized)) {
        return { rows: [{ class_grade: 'Class 10', section: 'A' }] };
      }
      if (/FROM institutional_exam_marks/i.test(normalized)) {
        return {
          rows: [
            { student_id: STUDENT_B, marks_obtained: 95, max_marks: 100, is_absent: false },
            { student_id: STUDENT_A, marks_obtained: 82, max_marks: 100, is_absent: false },
          ],
        };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  const req = await makeAuthedRequest(
    `http://localhost:3000/api/student/examinations/rank?exam_id=${EXAM_A}`,
    { role: 'STUDENT', sub: STUDENT_A, tenantId: TENANT_A }
  );
  const res = await getStudentRank(req);
  assert.equal(res.status, 200);
  const json = await res.json();
  assert.equal(json.rank, 2);
  assert.equal(json.totalStudents, 2);
  const serialized = JSON.stringify(json);
  assert.equal(serialized.includes(STUDENT_B), false, 'Peer student ID must not be exposed');
  assert.equal(serialized.includes('95'), false, 'Peer marks must not be exposed');
});

test('Task 3: GET /api/student/assignments strips answer keys before submission and POST /submit grades authoritatively', async (t) => {
  const previous = globalThis.__supabaseDbPool;
  const authoritativeQuestions = [
    { id: 'q1', question: '2+2?', options: ['3', '4'], correctOptionIndex: 1, marks: 5, explanation: '2+2=4' },
    { id: 'q2', question: '3+3?', options: ['6', '7'], correctOptionIndex: 0, marks: 5, explanation: '3+3=6' },
  ];

  globalThis.__supabaseDbPool = {
    async query(sql: string, params: any[]) {
      const normalized = sql.replace(/\s+/g, ' ').trim();
      if (/^SELECT s\.status/i.test(normalized) && /FROM institutional_students/i.test(normalized)) {
        return { rows: [{ status: 'active', inst_status: 'active' }] };
      }
      if (/FROM institutional_assignments/i.test(normalized) && /WHERE institution_id = \$1/i.test(normalized)) {
        return {
          rows: [
            {
              id: ASG_ACTIVE,
              institution_id: TENANT_A,
              assignment_type: 'ONLINE_TEST',
              max_marks: 10,
              status: 'ACTIVE',
              questions: authoritativeQuestions,
            },
            {
              id: ASG_SUBMITTED,
              institution_id: TENANT_A,
              assignment_type: 'ONLINE_TEST',
              max_marks: 10,
              status: 'EVALUATED',
              questions: authoritativeQuestions,
            },
          ],
        };
      }
      if (/FROM institutional_assignment_submissions/i.test(normalized) && /SELECT id, assignment_id/i.test(normalized)) {
        return {
          rows: [{ id: 'sub-1', assignment_id: ASG_SUBMITTED, student_id: STUDENT_A, status: 'EVALUATED' }],
        };
      }
      if (/FROM institutional_assignments/i.test(normalized) && /WHERE id = \$1 AND institution_id = \$2/i.test(normalized)) {
        return {
          rows: [{
            id: ASG_ACTIVE,
            institution_id: TENANT_A,
            assignment_type: 'ONLINE_TEST',
            max_marks: 10,
            questions: authoritativeQuestions,
            teacher_name: 'Dr. Verma',
          }],
        };
      }
      if (/SELECT id, full_name, student_code/i.test(normalized)) {
        return {
          rows: [{
            id: STUDENT_A,
            full_name: 'Aarav Sharma',
            student_code: '26101',
            roll_number: '1',
            class_grade: 'Class 10',
            section: 'A',
          }],
        };
      }
      if (/INSERT INTO institutional_assignment_submissions/i.test(normalized)) {
        return {
          rows: [{
            id: 'sub-new',
            assignment_id: ASG_ACTIVE,
            student_id: STUDENT_A,
            status: params[8],
            obtained_marks: params[15],
            max_marks: params[16],
            feedback: params[17],
            submitted_at: '2026-12-22T00:00:00Z',
          }],
        };
      }
      return { rows: [] };
    },
  };
  t.after(() => { globalThis.__supabaseDbPool = previous; });

  // 1. Pre-submission GET strips correctOptionIndex & explanation for active test
  const getReq = await makeAuthedRequest('http://localhost:3000/api/student/assignments', {
    role: 'STUDENT',
    sub: STUDENT_A,
    tenantId: TENANT_A,
  });
  const getRes = await getStudentAssignments(getReq);
  assert.equal(getRes.status, 200);
  const getJson = await getRes.json();
  const activeAsg = getJson.assignments.find((a: any) => a.id === ASG_ACTIVE);
  const submittedAsg = getJson.assignments.find((a: any) => a.id === ASG_SUBMITTED);
  assert.equal('correctOptionIndex' in activeAsg.questions[0], false, 'Answer key must be stripped before submission');
  assert.equal('explanation' in activeAsg.questions[0], false, 'Explanation must be stripped before submission');
  assert.equal(submittedAsg.questions[0].correctOptionIndex, 1, 'Answer key allowed after evaluation/submission');

  // 2. Server-side grading ignores forged client obtainedMarks and grades authoritatively (1/2 correct = 5/10)
  const submitReq = await makeAuthedRequest(`http://localhost:3000/api/student/assignments/${ASG_ACTIVE}/submit`, {
    method: 'POST',
    role: 'STUDENT',
    sub: STUDENT_A,
    tenantId: TENANT_A,
    body: {
      selectedAnswers: { q1: 1, q2: 1 }, // q1 right, q2 wrong -> 5/10 (50%)
      obtainedMarks: 999, // forged client score must be ignored
    },
  });
  const submitRes = await postStudentAssignmentSubmit(submitReq, {
    params: Promise.resolve({ id: ASG_ACTIVE }),
  });
  assert.equal(submitRes.status, 200);
  const submitJson = await submitRes.json();
  assert.equal(submitJson.gradedResult.obtainedMarks, 5);
  assert.equal(submitJson.gradedResult.correctCount, 1);
  assert.equal(submitJson.gradedResult.percentage, 50);
  assert.equal(submitJson.submission.obtained_marks, 5);
});
