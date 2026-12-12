const assert=require('node:assert/strict');
const { randomUUID }=require('node:crypto');
const { createServer }=require('node:net');
const { Pool }=require('pg');
const bcrypt=require('bcryptjs');

const base = new URL(process.env.TEST_BASE_URL || 'http://127.0.0.1:3107');
const database = new URL(process.env.DATABASE_URL || 'postgresql://agent@127.0.0.1:55437/alpha_audit');
const loopback = new Set(['localhost', '127.0.0.1', '[::1]']);
assert.ok(loopback.has(base.hostname) && loopback.has(database.hostname), 'Test requires loopback web and database hosts');
assert.match(database.pathname, /(?:audit|test)/, 'Use a disposable test database');
const db = new Pool({ connectionString: database.href });
const smtpMessages=[];
const smtp=createServer(socket=>{
  socket.write('220 local-audit SMTP\r\n');
  let buffer='', collecting=false, body='';
  socket.on('data',chunk=>{
    buffer+=chunk;
    let boundary;
    while ((boundary=buffer.indexOf('\r\n'))>=0) {
      const line=buffer.slice(0,boundary);
      buffer=buffer.slice(boundary+2);
      if (collecting) {
        if (line==='.') {collecting=false; smtpMessages.push(body); socket.write('250 stored locally\r\n');}
        else body+=line+'\n';
      } else if(line==='DATA') {
        collecting=true; body=''; socket.write('354 end with dot\r\n');
      } else if(line.startsWith('EHLO')) socket.write('250-local-audit\r\n250 AUTH PLAIN\r\n');
      else if(line.startsWith('AUTH')) socket.write('235 local auth OK\r\n');
      else if(line==='QUIT') socket.end('221 bye\r\n');
      else socket.write('250 OK\r\n');
    }
  });
});
const school=randomUUID(), schoolB=randomUUID(), teacher=randomUUID(), student=randomUUID(), studentB=randomUUID();
const suffix=school.slice(0,8);
const initial='CampusFirst!84', replacement='CampusSecond!93', reset='CampusReset!123';
const identity={admin:'admin-'+suffix+'@local.test',teacher:'teacher-'+suffix+'@local.test',student:'student-'+suffix+'@local.test',other:'other-'+suffix+'@local.test'};
async function call(path,{method='GET',body,token,cookie,expected=200,platform}={}){
  const headers={'content-type':'application/json','x-forwarded-for':'198.51.100.'+(1+parseInt(suffix.slice(0,2),16)%254)};
  if(token)headers.authorization='Bearer '+token;
  if(cookie)headers.cookie='session_token='+cookie;
  if(platform)headers['x-client-platform']=platform;
  const res=await fetch(new URL(path, base),{method,headers,body:body===undefined?undefined:JSON.stringify(body),redirect:'manual'});
  const type=res.headers.get('content-type')||'';
  const data=type.includes('application/json')?await res.json():{};
  assert.equal(res.status,expected,path+' '+JSON.stringify({code:data.code,error:data.error}));
  return data;
}
const login=(email,password,platform='mobile',expected=200)=>call('/api/auth/login',{method:'POST',body:{email,password},expected,platform});
const change=(token,password,opts)=>call('/api/auth/change-password',{method:'POST',body:{currentPassword:initial,newPassword:password,confirmPassword:password},...opts});
async function main(){
  await new Promise(resolve=>smtp.listen(Number(process.env.SMTP_PORT || 52525), '127.0.0.1', resolve));
  const meta=JSON.stringify({password_hash:await bcrypt.hash(initial,10),must_change_password:true});
  await db.query('INSERT INTO institutions(id,name,slug,location,contact_email,notes,status) VALUES ($1,$2,$3,$4,$5,$6,\'active\'),($7,$8,$9,$4,$10,$6,\'active\')',[school,'Synthetic A','test-a-'+suffix,'Test campus',identity.admin,meta,schoolB,'Synthetic B','test-b-'+suffix,identity.other]);
  await db.query('INSERT INTO institutional_staff(id,institution_id,full_name,email,status,account_access) VALUES ($1,$2,\'Synthetic Teacher\',$3,\'active\',$4)',[teacher,school,identity.teacher,meta]);
  await db.query('INSERT INTO institutional_students(id,institution_id,full_name,student_email,student_code,class_grade,section,status,account_access) VALUES ($1,$2,\'Synthetic Student\',$3,$4,\'Class 7\',\'A\',\'active\',$5),($6,$7,\'Other Tenant Student\',$8,$4,\'Class 7\',\'A\',\'active\',$5)',[student,school,identity.student,'71'+Date.now(),meta,studentB,schoolB,'other-student-'+suffix+'@local.test']);
  await db.query('INSERT INTO institutional_fee_receipts(institution_id,student_id) VALUES ($1,$2)', [school, student]);
  await db.query('INSERT INTO institutional_attendance_records(institution_id,student_id,date,status) VALUES ($1,$2,CURRENT_DATE,\'PRESENT\')',[school,student]);
  const tokens={};
  for(const role of ['admin','teacher','student']){
    const via=role==='student'?'mobile':'web';
    const started=await login(identity[role],initial,via);
    assert.equal(started.user.mustChangePassword,true);
    assert.equal(started.redirectUrl,'/change-password');
    const args=role==='student'?{token:started.token}:{cookie:started.token};
    const changed=await change(started.token,replacement,args);
    assert.ok(changed.token);
    const revoked=await call('/api/auth/session',args);
    assert.equal(revoked.authenticated,false);
    await login(identity[role],initial,via,401);
    const fresh=await login(identity[role],replacement,via);
    assert.equal(fresh.user.mustChangePassword,false);
    assert.equal((await call('/api/auth/session',{token:fresh.token})).authenticated,true);
    const before=smtpMessages.length;
    await call('/api/auth/forgot-password',{method:'POST',body:{email:identity[role]}});
    assert.equal(smtpMessages.length,before+1);
    const otp=smtpMessages.at(-1).match(/password is:\s*(\d{6})/)?.[1];
    assert.ok(otp,'OTP arrived in local mailbox');
    const resetBody={email:identity[role],otp,newPassword:reset,confirmPassword:reset};
    await call('/api/auth/reset-password',{method:'POST',body:resetBody});
    await call('/api/auth/reset-password',{method:'POST',body:resetBody,expected:400});
    await login(identity[role],replacement,via,401);
    tokens[role]=(await login(identity[role],reset,via)).token;
    console.log(role+' first change, old session, OTP delivery, OTP reuse, new password verified');
  }
  await db.query(`UPDATE institutions SET current_academic_year = '2026-2027' WHERE id = $1`, [school]);
  await db.query(`
    INSERT INTO institutional_timetable_master
      (institution_id, academic_year, status, class_name, grade, section, day_of_week, period_number, subject, room_number, start_time, end_time, time_slot, teacher_name)
    VALUES ($1, '2026-2027', 'published', 'Class 7 - A', 'Class 7', 'A', 'Monday', 1, 'Mathematics', 'Local 1', '08:00', '08:45', '08:00 - 08:45', 'Synthetic Teacher'),
           ($1, '2026-2027', 'draft', 'Class 7 - A', 'Class 7', 'A', 'Monday', 2, 'Draft subject', 'Local 1', '08:00', '08:45', '08:00 - 08:45', 'Synthetic Teacher'),
           ($1, '2026-2027', 'published', 'Class 7 - B', 'Class 7', 'B', 'Monday', 1, 'Other section', 'Local 1', '08:00', '08:45', '08:00 - 08:45', 'Synthetic Teacher'),
           ($2, '2026-2027', 'published', 'Class 7 - A', 'Class 7', 'A', 'Monday', 1, 'Other school', 'Local 1', '08:00', '08:45', '08:00 - 08:45', 'Synthetic Teacher');
  `, [school, schoolB]);
  await db.query(`
    INSERT INTO institutional_notices (institution_id, title, content, target_audience, status)
    VALUES ($1, 'Student notice', 'Synthetic content', 'students', 'active'),
           ($1, 'Teacher notice', 'Synthetic content', 'staff', 'active'),
           ($1, 'Archived notice', 'Synthetic content', 'all', 'archived'),
           ($2, 'Other tenant', 'Synthetic content', 'all', 'active');
  `, [school, schoolB]);
  const studentAuth = { token: tokens.student };
  const timetable = await call('/api/student/timetable', studentAuth);
  assert.deepEqual(timetable.schedule['Class 7 - A'].Monday.map((slot) => slot.subject), ['Mathematics']);
  assert.deepEqual(Object.keys(timetable.schedule), ['Class 7 - A']);
  assert.equal((await call('/api/student/attendance', studentAuth)).attendedDays, 1);
  assert.deepEqual((await call('/api/mobile/notices', studentAuth)).notices.map((n) => n.title), ['Student notice']);
  assert.deepEqual((await call('/api/mobile/notices', { token: tokens.teacher })).notices.map((n) => n.title), ['Teacher notice']);
  await call('/api/student/timetable', { token: tokens.teacher, expected: 403 });
  await call('/api/student/attendance', { expected: 401 });
  console.log('Mobile timetable, attendance and notice endpoints verified with local records');
  const studentPath='/api/institution/students/'+student;
  const admin={token:tokens.admin};
  await call('/api/institution/students/'+studentB,{...admin,method:'DELETE',expected:404});
  await call(studentPath,{token:tokens.teacher,method:'DELETE',expected:403});
  async function setStudentStatus(status){
    await call('/api/institution/students',{...admin,method:'PATCH',body:{action:'bulk_status_change',status,student_ids:[student]}});
  }
  await setStudentStatus('inactive');
  assert.equal((await call('/api/auth/session',{token:tokens.student})).authenticated,false);
  await login(identity.student,reset,'mobile',401);
  const inactive=await call('/api/institution/students',admin);
  assert.ok(inactive.students.some(s=>s.id===student && s.status==='inactive'));
  await setStudentStatus('active');
  tokens.student=(await login(identity.student,reset)).token;
  const teacherPath='/api/institution/staff/'+teacher;
  await call(teacherPath,{...admin,method:'PUT',body:{status:'inactive'}});
  assert.equal((await call('/api/auth/session',{cookie:tokens.teacher})).authenticated,false);
  assert.equal((await call('/api/auth/session',{token:tokens.teacher})).authenticated,false);
  await call('/api/auth/mobile-claim',{token:tokens.teacher,expected:401});
  const teacherPage = await fetch(new URL('/teacher', base), {
    headers: { cookie: 'session_token=' + tokens.teacher }, redirect: 'manual',
  });
  const redirected = teacherPage.status === 307
    ? teacherPage.headers.get('location')?.endsWith('/login')
    : teacherPage.status === 200 && (await teacherPage.text()).includes('NEXT_REDIRECT;replace;/login;307');
  assert.ok(redirected, 'Disabled teacher is redirected before the teacher portal renders');
  await login(identity.teacher,reset,'web',401);
  await call(teacherPath,{...admin,method:'PUT',body:{status:'active'}});
  await login(identity.teacher,reset,'web');
  await call(studentPath,{...admin,method:'DELETE'});
  await call(studentPath,{...admin,expected:404});
  const list=await call('/api/institution/students',admin);
  assert.equal(list.stats.totalStudents,0);
  assert.ok(!list.students.some(s=>s.id===student));
  assert.equal((await call('/api/auth/session',{token:tokens.student})).authenticated,false);
  await call('/api/auth/mobile-claim',{token:tokens.student,expected:401});
  await login(identity.student,reset,'mobile',401);
  const history=await db.query('SELECT count(*)::int AS count FROM institutional_attendance_records WHERE student_id=$1',[student]);
  assert.equal(history.rows[0].count,1);
  const fees = await db.query('SELECT count(*)::int AS count FROM institutional_fee_receipts WHERE student_id = $1', [student]);
  assert.equal(fees.rows[0].count, 1);
  console.log('Soft-delete visibility, attendance history, wrong role/tenant rejection, and deactivation/reactivation verified');
}
main().catch(err=>{console.error(err);process.exitCode=1}).finally(async()=>{await db.end();smtp.close()});
