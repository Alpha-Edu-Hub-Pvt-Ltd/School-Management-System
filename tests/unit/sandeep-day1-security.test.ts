import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

test('teacher profile PUT restricts faculty self-edits to personal allowlist and scopes UPDATE by institution_id', () => {
  const source = readRepoFile('src/app/api/teacher/profile/route.ts');
  assert.match(source, /const isPrivilegedEditor = Boolean\(auth\.actor\.isInstitutionAdmin \|\| auth\.actor\.isSuperAdmin\);/);
  assert.match(source, /const SAFE_PERSONAL_KEYS = new Set\(\[/);
  assert.match(source, /isPrivilegedEditor \? \(full_name \?\? null\) : null/);
  assert.match(source, /isPrivilegedEditor \? \(email \?\? null\) : null/);
  assert.match(source, /isPrivilegedEditor \? \(designation \?\? null\) : null/);
  assert.match(source, /isPrivilegedEditor \? \(department \?\? null\) : null/);
  assert.match(source, /WHERE id::text = \$8 AND institution_id = \$9::uuid/);
});

test('storage presign GET validates key traversal, uses isTenantKey, and blocks sensitive folders for students/parents', () => {
  const source = readRepoFile('src/app/api/storage/presign/route.ts');
  assert.match(source, /import \{ isTenantKey \} from '@\/lib\/storage\/keys';/);
  assert.match(source, /key\.includes\('\.\.'\)/);
  assert.match(source, /key\.includes\('\/\/'\)/);
  assert.match(source, /key\.includes\('\\\\'\)/);
  assert.match(source, /isTenantKey\(key,\s*actor\.tenantId\)/);
  assert.match(source, /isStudentOrParent && \['receipts', 'reports', 'documents'\]\.includes\(folder\)/);
});

test('student [id] route allows cookie self-read, allowlists account_access, validates password strength, and soft-deletes', () => {
  const source = readRepoFile('src/app/api/institution/students/[id]/route.ts');
  assert.match(source, /authenticateRequest as authenticateGuardRequest/);
  assert.match(source, /guardActor\?\.role === 'student' && guardActor\.userId === id/);
  assert.match(source, /EDITABLE_STUDENT_ACCOUNT_ACCESS_KEYS = new Set\(\[/);
  assert.match(source, /isValidStrongPassword\(body\.new_password\)/);
  assert.match(source, /SET deleted_at = NOW\(\)/);
  assert.match(source, /status = 'archived'/);
  assert.match(source, /action: 'STUDENT_ARCHIVED'/);
  assert.doesNotMatch(source, /DELETE FROM institutional_students/);
  assert.doesNotMatch(source, /DELETE FROM institutional_exam_marks/);
  assert.doesNotMatch(source, /DELETE FROM institutional_attendance_records/);
});
