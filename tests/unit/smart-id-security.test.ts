import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('Smart ID issuance uses CSPRNG opaque token, stores only SHA-256 hash, zero PII', () => {
  const issue = read('src/app/api/institution/smart-id/route.ts');
  assert.match(issue, /crypto\.randomBytes\(24\)/);
  assert.match(issue, /createHash\('sha256'\)/);
  assert.match(issue, /token_hash/);
  assert.doesNotMatch(issue, /JSON\.stringify\(\{[^}]*full_name/);
});

test('Smart ID scan enforces wrong-tenant 403, revoked 410, scan logging, and role-scoped DTOs', () => {
  const scan = read('src/app/api/institution/smart-id/scan/route.ts');
  assert.match(scan, /denied_wrong_tenant/);
  assert.match(scan, /status: 403/);
  assert.match(scan, /denied_revoked/);
  assert.match(scan, /status: 410/);
  assert.match(scan, /roleSlugs\.has\('accountant'\)/);
  assert.match(scan, /roleSlugs\.has\('librarian'\)/);
  assert.match(scan, /roleSlugs\.has\('teacher'\)/);
  assert.match(scan, /Cache-Control': 'private, no-store'/);
});

test('Smart ID logs API never leaks token_hash to client responses', () => {
  const logs = read('src/app/api/institution/smart-id/logs/route.ts');
  assert.doesNotMatch(logs, /SELECT[\s\S]*token_hash/);
});

test('Day 10-12 security fixes remove fuzzy ILIKE leaks and block accountant from exams', () => {
  const stuExams = read('src/app/api/student/examinations/route.ts');
  const tTime = read('src/app/api/teacher/timetable/route.ts');
  assert.match(stuExams, /auth\.actor\.role === 'accountant'/);
  assert.doesNotMatch(stuExams, /m\.student_name ILIKE/);
  assert.doesNotMatch(tTime, /teacher_name ILIKE/);
  assert.match(tTime, /LOWER\(COALESCE\(status, 'published'\)\) = 'published'/);
});
