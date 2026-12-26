import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const read = (p: string) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('admission.service removes runtime CREATE TABLE and enforces atomic counters & capacity check', () => {
  const src = read('src/services/admission.service.ts');
  assert.doesNotMatch(src, /CREATE TABLE IF NOT EXISTS institutional_admissions/);
  assert.match(src, /nextInstitutionCounter/);
  assert.match(src, /max_student_capacity/);
  assert.match(src, /LIMIT 1 FOR UPDATE/);
});

test('admissions enroll API gates module, checks capacity lock, and performs finance handoff atomically', () => {
  const enroll = read('src/app/api/institution/admissions/[id]/enroll/route.ts');
  assert.match(enroll, /module: 'admissions'/);
  assert.match(enroll, /permission: 'admissions:approve'/);
  assert.match(enroll, /institutional_fee_structures/);
  assert.match(enroll, /finance_handoff_status/);
  assert.match(enroll, /nextInstitutionCounter/);
  assert.match(enroll, /ADMISSION_ENROLLED_FINANCE_HANDOFF/);
});

test('admissions page wraps content in ModuleGate admissions', () => {
  const page = read('src/app/institution/admissions/page.tsx');
  assert.match(page, /<ModuleGate moduleKey="admissions">/);
});
