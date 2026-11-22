const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:anu0110W@!!@[2406:da14:1772:ea00:18d3:54d6:ede:f87f]:5432/postgres'
});

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
const PERIODS = [
  { number: 1, startTime: '08:30 AM', endTime: '09:15 AM', label: 'Period 1' },
  { number: 2, startTime: '09:15 AM', endTime: '10:00 AM', label: 'Period 2' },
  // 10:00 - 10:15 Recess
  { number: 3, startTime: '10:15 AM', endTime: '11:00 AM', label: 'Period 3' },
  { number: 4, startTime: '11:00 AM', endTime: '11:45 AM', label: 'Period 4' },
  // 11:45 - 12:30 Lunch
  { number: 5, startTime: '12:30 PM', endTime: '01:15 PM', label: 'Period 5' },
  { number: 6, startTime: '01:15 PM', endTime: '02:00 PM', label: 'Period 6' },
];

// Subject period allocations per grade level (Total 30 periods per week)
const GRADE_CURRICULUM = {
  '10': [
    { subject: 'Mathematics', periodsPerWeek: 6 },
    { subject: 'Science', periodsPerWeek: 6 },
    { subject: 'English', periodsPerWeek: 5 },
    { subject: 'Social Science', periodsPerWeek: 5 },
    { subject: 'Computer Science', periodsPerWeek: 3 },
    { subject: 'Biology', periodsPerWeek: 3 },
    { subject: 'Physical Education', periodsPerWeek: 2 },
  ],
  '9': [
    { subject: 'Mathematics', periodsPerWeek: 6 },
    { subject: 'Science', periodsPerWeek: 6 },
    { subject: 'English', periodsPerWeek: 5 },
    { subject: 'Social Science', periodsPerWeek: 5 },
    { subject: 'Computer Science', periodsPerWeek: 3 },
    { subject: 'Biology', periodsPerWeek: 3 },
    { subject: 'Physical Education', periodsPerWeek: 2 },
  ],
  '8': [
    { subject: 'Mathematics', periodsPerWeek: 6 },
    { subject: 'Science', periodsPerWeek: 5 },
    { subject: 'English', periodsPerWeek: 5 },
    { subject: 'Social Science', periodsPerWeek: 4 },
    { subject: 'Hindi', periodsPerWeek: 4 },
    { subject: 'Computer Science', periodsPerWeek: 3 },
    { subject: 'Physical Education', periodsPerWeek: 3 },
  ]
};

async function testGenerator() {
  const classroomsRes = await pool.query(`
    SELECT id, room_number, name, assigned_grade, assigned_section 
    FROM institutional_infrastructure 
    WHERE space_type = 'classroom'
    ORDER BY assigned_grade DESC, assigned_section ASC;
  `);
  const classrooms = classroomsRes.rows;

  const staffRes = await pool.query(`
    SELECT id, staff_code, full_name, designation, department, academic_duties 
    FROM institutional_staff 
    WHERE staff_type = 'Teacher';
  `);
  const teachers = staffRes.rows.map(t => {
    let subjects = [];
    if (t.academic_duties && Array.isArray(t.academic_duties.subjects)) {
      subjects = t.academic_duties.subjects;
    }
    return {
      id: t.id,
      name: t.full_name,
      designation: t.designation,
      subjects: subjects
    };
  });

  console.log(`Loaded ${classrooms.length} classrooms and ${teachers.length} teachers.`);

  // Map which teachers can teach which subject
  function getEligibleTeachers(subject) {
    const sLower = subject.toLowerCase();
    const eligible = teachers.filter(t => {
      return t.subjects.some(ts => {
        const tsLower = ts.toLowerCase();
        return tsLower.includes(sLower) || sLower.includes(tsLower);
      });
    });
    return eligible.length > 0 ? eligible : [teachers[0]]; // fallback
  }

  // Generate schedule matrix:
  // key: `${day}-${periodNumber}` -> Set of occupied teacher_ids
  const teacherOccupancy = new Map();
  // classKey -> Map(`${day}-${periodNumber}`, slot)
  const masterTimetable = [];
  let conflicts = 0;

  // Track teacher weekly workload
  const teacherPeriodsCount = {};
  teachers.forEach(t => { teacherPeriodsCount[t.id] = 0; });

  for (const day of DAYS) {
    for (const period of PERIODS) {
      const slotKey = `${day}-${period.number}`;
      teacherOccupancy.set(slotKey, new Set());
    }
  }

  // For each class, prepare their weekly subject pool
  const classSubjectPools = {};
  classrooms.forEach(c => {
    const grade = c.assigned_grade;
    const curriculum = GRADE_CURRICULUM[grade] || GRADE_CURRICULUM['10'];
    const pool = [];
    curriculum.forEach(req => {
      for (let i = 0; i < req.periodsPerWeek; i++) {
        pool.push(req.subject);
      }
    });
    // Shuffle pool deterministically or semi-randomly
    pool.sort(() => Math.random() - 0.5);
    classSubjectPools[c.id] = pool;
  });

  // Assign periods for each slot (day x period) across classes
  for (const day of DAYS) {
    for (const period of PERIODS) {
      const slotKey = `${day}-${period.number}`;
      const busyTeachers = teacherOccupancy.get(slotKey);

      for (const cls of classrooms) {
        const pool = classSubjectPools[cls.id];
        if (pool.length === 0) continue;

        // Find a subject from pool where eligible teacher is NOT busy
        let chosenSubjectIndex = -1;
        let chosenTeacher = null;

        for (let i = 0; i < pool.length; i++) {
          const candidateSubject = pool[i];
          const eligibleTeachers = getEligibleTeachers(candidateSubject);
          // Pick eligible teacher with lowest workload who is free
          const freeTeachers = eligibleTeachers.filter(t => !busyTeachers.has(t.id));
          if (freeTeachers.length > 0) {
            freeTeachers.sort((a, b) => (teacherPeriodsCount[a.id] || 0) - (teacherPeriodsCount[b.id] || 0));
            chosenSubjectIndex = i;
            chosenTeacher = freeTeachers[0];
            break;
          }
        }

        // If no free eligible teacher found, pick any free teacher as substitute
        if (!chosenTeacher) {
          const allFreeTeachers = teachers.filter(t => !busyTeachers.has(t.id));
          if (allFreeTeachers.length > 0) {
            allFreeTeachers.sort((a, b) => (teacherPeriodsCount[a.id] || 0) - (teacherPeriodsCount[b.id] || 0));
            chosenTeacher = allFreeTeachers[0];
            chosenSubjectIndex = 0; // use first remaining subject
          } else {
            // Hard conflict: all teachers busy
            conflicts++;
            chosenTeacher = teachers[0];
            chosenSubjectIndex = 0;
          }
        }

        const subject = pool.splice(chosenSubjectIndex, 1)[0];
        busyTeachers.add(chosenTeacher.id);
        teacherPeriodsCount[chosenTeacher.id] = (teacherPeriodsCount[chosenTeacher.id] || 0) + 1;

        masterTimetable.push({
          class_name: `Class ${cls.assigned_grade} - ${cls.assigned_section}`,
          grade: cls.assigned_grade,
          section: cls.assigned_section,
          room_number: cls.room_number,
          day_of_week: day,
          period_number: period.number,
          time_slot: `${period.startTime} - ${period.endTime}`,
          start_time: period.startTime,
          end_time: period.endTime,
          subject: subject,
          teacher_id: chosenTeacher.id,
          teacher_name: chosenTeacher.name,
          is_break: false
        });
      }
    }
  }

  console.log(`\nGenerated Master Timetable:`);
  console.log(`Total Slots Created: ${masterTimetable.length} (Expected 330)`);
  console.log(`Conflicts: ${conflicts}`);
  console.log('\nTeacher Workload:');
  teachers.forEach(t => {
    console.log(`- ${t.name} (${t.designation}): ${teacherPeriodsCount[t.id]} periods / week`);
  });

  // Verify Riya Sharma's schedule
  const riyaSlots = masterTimetable.filter(s => s.teacher_name === 'Riya Sharma');
  console.log(`\nRiya Sharma has ${riyaSlots.length} teaching periods assigned across classes:`, 
    [...new Set(riyaSlots.map(s => s.class_name))]);

  await pool.end();
}

testGenerator();
