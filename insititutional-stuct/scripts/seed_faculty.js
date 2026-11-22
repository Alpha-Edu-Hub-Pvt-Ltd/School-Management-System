const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://postgres:anu0110W@!!@[2406:da14:1772:ea00:18d3:54d6:ede:f87f]:5432/postgres'
});

async function seedFaculty() {
  try {
    const instRes = await pool.query('SELECT id FROM institutions LIMIT 1');
    if (!instRes.rows.length) {
      console.log('No institution found');
      return;
    }
    const instId = instRes.rows[0].id;

    const existingRes = await pool.query('SELECT email FROM institutional_staff WHERE institution_id = $1', [instId]);
    const existingEmails = new Set(existingRes.rows.map(r => r.email));

    const faculty = [
      {
        staff_code: 'STF-2026-015',
        full_name: 'Dr. Rajesh Kumar',
        email: 'rajesh.kumar@greenvalleyschool.edu.in',
        phone: '+91 98112 34567',
        designation: 'PGT Physics & Science',
        department: 'Science',
        staff_type: 'Teacher',
        monthly_salary: 62000,
        academic_duties: {
          subjects: ['Science', 'Physics', 'Chemistry', 'General Science'],
          classes_taught: ['Class 10 A', 'Class 10 B', 'Class 9 A'],
          timetable: [],
          periods_per_week: 24,
          weekly_workload_hours: '30 Hours'
        }
      },
      {
        staff_code: 'STF-2026-016',
        full_name: 'Ananya Iyer',
        email: 'ananya.iyer@greenvalleyschool.edu.in',
        phone: '+91 98223 45678',
        designation: 'TGT English Literature',
        department: 'English',
        staff_type: 'Teacher',
        monthly_salary: 54000,
        academic_duties: {
          subjects: ['English', 'English Literature', 'Grammar & Composition'],
          classes_taught: ['Class 10 A', 'Class 9 A', 'Class 8 A'],
          timetable: [],
          periods_per_week: 25,
          weekly_workload_hours: '31 Hours'
        }
      },
      {
        staff_code: 'STF-2026-017',
        full_name: 'Vikram Patel',
        email: 'vikram.patel@greenvalleyschool.edu.in',
        phone: '+91 98334 56789',
        designation: 'TGT Social Science',
        department: 'Social Studies',
        staff_type: 'Teacher',
        monthly_salary: 52000,
        academic_duties: {
          subjects: ['Social Science', 'History & Civics', 'Geography'],
          classes_taught: ['Class 10 A', 'Class 9 B', 'Class 8 B'],
          timetable: [],
          periods_per_week: 22,
          weekly_workload_hours: '28 Hours'
        }
      },
      {
        staff_code: 'STF-2026-018',
        full_name: 'Neha Gupta',
        email: 'neha.gupta@greenvalleyschool.edu.in',
        phone: '+91 98445 67890',
        designation: 'Computer & AI Specialist',
        department: 'Computer Science',
        staff_type: 'Teacher',
        monthly_salary: 58000,
        academic_duties: {
          subjects: ['Computer Science', 'Artificial Intelligence & Coding', 'Information Technology'],
          classes_taught: ['Class 10 A', 'Class 9 A', 'Class 8 A'],
          timetable: [],
          periods_per_week: 20,
          weekly_workload_hours: '25 Hours'
        }
      },
      {
        staff_code: 'STF-2026-019',
        full_name: 'Sunita Verma',
        email: 'sunita.verma@greenvalleyschool.edu.in',
        phone: '+91 98556 78901',
        designation: 'TGT Hindi & Sanskrit',
        department: 'Languages',
        staff_type: 'Teacher',
        monthly_salary: 50000,
        academic_duties: {
          subjects: ['Hindi', 'Hindi Literature', 'Sanskrit'],
          classes_taught: ['Class 8 A', 'Class 8 B', 'Class 8 C'],
          timetable: [],
          periods_per_week: 20,
          weekly_workload_hours: '25 Hours'
        }
      },
      {
        staff_code: 'STF-2026-020',
        full_name: 'Amit Singh',
        email: 'amit.singh@greenvalleyschool.edu.in',
        phone: '+91 98667 89012',
        designation: 'Sports & PE Director',
        department: 'Physical Education',
        staff_type: 'Teacher',
        monthly_salary: 48000,
        academic_duties: {
          subjects: ['Physical Education', 'Sports & Athletics', 'Health Education'],
          classes_taught: ['Class 10 A', 'Class 9 A', 'Class 8 A'],
          timetable: [],
          periods_per_week: 18,
          weekly_workload_hours: '22 Hours'
        }
      },
      {
        staff_code: 'STF-2026-021',
        full_name: 'Priya Nair',
        email: 'priya.nair@greenvalleyschool.edu.in',
        phone: '+91 98778 90123',
        designation: 'PGT Biology & Env. Science',
        department: 'Science',
        staff_type: 'Teacher',
        monthly_salary: 60000,
        academic_duties: {
          subjects: ['Biology', 'Environmental Science', 'Science'],
          classes_taught: ['Class 10 C', 'Class 10 D', 'Class 9 C'],
          timetable: [],
          periods_per_week: 22,
          weekly_workload_hours: '28 Hours'
        }
      }
    ];

    for (const f of faculty) {
      if (!existingEmails.has(f.email)) {
        await pool.query(
          `INSERT INTO institutional_staff (
            institution_id, staff_code, full_name, email, phone, 
            designation, department, staff_type, employment_type, 
            date_joined, reporting_to, status, monthly_salary, academic_duties
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Full-time', '2024-06-01', 'Principal', 'active', $9, $10)`,
          [instId, f.staff_code, f.full_name, f.email, f.phone, f.designation, f.department, f.staff_type, f.monthly_salary, JSON.stringify(f.academic_duties)]
        );
        console.log('Inserted:', f.full_name);
      }
    }

    // Update Riya Sharma subjects
    await pool.query(
      `UPDATE institutional_staff 
       SET academic_duties = jsonb_set(
         COALESCE(academic_duties, '{}'::jsonb),
         '{subjects}',
         '["Mathematics", "Higher Mathematics", "Algebra & Geometry", "Applied Statistics"]'::jsonb
       )
       WHERE designation ILIKE '%Mathematics%' OR email ILIKE '%riya%'`
    );
    console.log('Riya Sharma subjects updated.');

    const res = await pool.query('SELECT id, full_name, designation, department, academic_duties->>\'subjects\' as subjects FROM institutional_staff WHERE staff_type = \'Teacher\'');
    console.log(`\nSuccessfully active faculty count: ${res.rows.length}`);
    res.rows.forEach(r => console.log(`- ${r.full_name} (${r.designation}): ${r.subjects}`));
  } catch (err) {
    console.error('Error in seedFaculty:', err);
  } finally {
    await pool.end();
  }
}

seedFaculty();
