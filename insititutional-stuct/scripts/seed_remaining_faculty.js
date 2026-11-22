const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:anu0110W@!!@[2406:da14:1772:ea00:18d3:54d6:ede:f87f]:5432/postgres'
});

async function addRemainingFaculty() {
  const instId = (await pool.query('SELECT id FROM institutions LIMIT 1;')).rows[0].id;
  const existing = await pool.query('SELECT email FROM institutional_staff WHERE institution_id = $1;', [instId]);
  const existingEmails = new Set(existing.rows.map(r => r.email));

  const extraFaculty = [
    {
      staff_code: 'STF-2026-022',
      full_name: 'Manoj Tiwari',
      email: 'manoj.tiwari@greenvalleyschool.edu.in',
      phone: '+91 98889 01234',
      designation: 'TGT Mathematics',
      department: 'Mathematics',
      staff_type: 'Teacher',
      monthly_salary: 52000,
      academic_duties: {
        subjects: ['Mathematics', 'Basic Geometry', 'Arithmetic'],
        classes_taught: ['Class 8 A', 'Class 8 B', 'Class 8 C', 'Class 9 A'],
        timetable: [],
        periods_per_week: 25,
        weekly_workload_hours: '31 Hours'
      }
    },
    {
      staff_code: 'STF-2026-023',
      full_name: 'Kavita Rao',
      email: 'kavita.rao@greenvalleyschool.edu.in',
      phone: '+91 98990 12345',
      designation: 'TGT Science & Chemistry',
      department: 'Science',
      staff_type: 'Teacher',
      monthly_salary: 53000,
      academic_duties: {
        subjects: ['Science', 'Chemistry', 'General Science'],
        classes_taught: ['Class 8 A', 'Class 8 B', 'Class 9 B'],
        timetable: [],
        periods_per_week: 24,
        weekly_workload_hours: '30 Hours'
      }
    },
    {
      staff_code: 'STF-2026-024',
      full_name: 'Deepa Menon',
      email: 'deepa.menon@greenvalleyschool.edu.in',
      phone: '+91 98101 23456',
      designation: 'TGT English & Communication',
      department: 'English',
      staff_type: 'Teacher',
      monthly_salary: 51000,
      academic_duties: {
        subjects: ['English', 'Grammar & Composition', 'Communicative English'],
        classes_taught: ['Class 8 B', 'Class 8 C', 'Class 9 C'],
        timetable: [],
        periods_per_week: 24,
        weekly_workload_hours: '30 Hours'
      }
    },
    {
      staff_code: 'STF-2026-025',
      full_name: 'Suresh Joshi',
      email: 'suresh.joshi@greenvalleyschool.edu.in',
      phone: '+91 98112 34568',
      designation: 'TGT History & Civics',
      department: 'Social Studies',
      staff_type: 'Teacher',
      monthly_salary: 50000,
      academic_duties: {
        subjects: ['Social Science', 'History & Civics', 'Geography'],
        classes_taught: ['Class 8 A', 'Class 8 C', 'Class 9 D'],
        timetable: [],
        periods_per_week: 22,
        weekly_workload_hours: '28 Hours'
      }
    },
    {
      staff_code: 'STF-2026-026',
      full_name: 'Rohit Verma',
      email: 'rohit.verma@greenvalleyschool.edu.in',
      phone: '+91 98123 45679',
      designation: 'Assistant IT Instructor',
      department: 'Computer Science',
      staff_type: 'Teacher',
      monthly_salary: 45000,
      academic_duties: {
        subjects: ['Computer Science', 'Artificial Intelligence & Coding', 'Information Technology'],
        classes_taught: ['Class 8 B', 'Class 9 B'],
        timetable: [],
        periods_per_week: 20,
        weekly_workload_hours: '25 Hours'
      }
    },
    {
      staff_code: 'STF-2026-027',
      full_name: 'Meenakshi Sundaram',
      email: 'meenakshi.s@greenvalleyschool.edu.in',
      phone: '+91 98134 56780',
      designation: 'Librarian & Arts Mentor',
      department: 'Arts & Humanities',
      staff_type: 'Teacher',
      monthly_salary: 47000,
      academic_duties: {
        subjects: ['Library & Reading', 'Arts & Music', 'Social Science'],
        classes_taught: ['Class 10 A', 'Class 10 B', 'Class 9 A'],
        timetable: [],
        periods_per_week: 18,
        weekly_workload_hours: '22 Hours'
      }
    }
  ];

  for (const f of extraFaculty) {
    if (!existingEmails.has(f.email)) {
      await pool.query(
        `INSERT INTO institutional_staff (
          institution_id, staff_code, full_name, email, phone, 
          designation, department, staff_type, employment_type, 
          date_joined, reporting_to, status, monthly_salary, academic_duties
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Full-time', '2024-06-01', 'Principal', 'active', $9, $10)`,
        [instId, f.staff_code, f.full_name, f.email, f.phone, f.designation, f.department, f.staff_type, f.monthly_salary, JSON.stringify(f.academic_duties)]
      );
      console.log('Inserted additional faculty:', f.full_name);
    }
  }

  const allStaff = await pool.query('SELECT full_name, designation FROM institutional_staff WHERE staff_type = \'Teacher\';');
  console.log(`\nTotal Active Teaching Faculty in Green Valley School: ${allStaff.rows.length}`);
  allStaff.rows.forEach(r => console.log(`• ${r.full_name} (${r.designation})`));

  await pool.end();
}

addRemainingFaculty();
