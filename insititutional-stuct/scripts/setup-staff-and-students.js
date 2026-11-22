const { Client } = require('pg');

async function setupStaffAndStudents() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:anu0110W%40%21%21@db.yfqklviecoirahttyhul.supabase.co:5432/postgres',
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();
    console.log('Connected to Supabase PostgreSQL...');

    await client.query(`
      CREATE TABLE IF NOT EXISTS institutional_staff (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        institution_id UUID REFERENCES institutions(id) ON DELETE CASCADE,
        staff_code VARCHAR(50) UNIQUE NOT NULL,
        full_name VARCHAR(150) NOT NULL,
        email VARCHAR(255) NOT NULL,
        phone VARCHAR(50) NOT NULL,
        designation VARCHAR(100) NOT NULL,
        staff_type VARCHAR(50) NOT NULL DEFAULT 'Teacher',
        department VARCHAR(100) NOT NULL,
        employment_type VARCHAR(50) NOT NULL DEFAULT 'Full-time',
        date_joined DATE NOT NULL DEFAULT '2023-06-12',
        reporting_to VARCHAR(150) NOT NULL DEFAULT 'Principal',
        status VARCHAR(50) NOT NULL DEFAULT 'active',
        avatar_url TEXT,
        monthly_salary NUMERIC(10, 2) NOT NULL DEFAULT 45000.00,
        personal_details JSONB DEFAULT '{}'::jsonb,
        employment_details JSONB DEFAULT '{}'::jsonb,
        academic_duties JSONB DEFAULT '{}'::jsonb,
        attendance_stats JSONB DEFAULT '{}'::jsonb,
        leave_details JSONB DEFAULT '{}'::jsonb,
        salary_payroll JSONB DEFAULT '{}'::jsonb,
        documents JSONB DEFAULT '[]'::jsonb,
        performance JSONB DEFAULT '{}'::jsonb,
        account_access JSONB DEFAULT '{}'::jsonb,
        career_history JSONB DEFAULT '[]'::jsonb,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_students (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        institution_id UUID REFERENCES institutions(id) ON DELETE CASCADE,
        student_code VARCHAR(50) UNIQUE NOT NULL,
        full_name VARCHAR(150) NOT NULL,
        class_grade VARCHAR(50) NOT NULL,
        section VARCHAR(10) NOT NULL,
        roll_number VARCHAR(20) NOT NULL,
        dob DATE DEFAULT '2011-04-15',
        gender VARCHAR(20) DEFAULT 'Male',
        parent_name VARCHAR(150) NOT NULL,
        parent_phone VARCHAR(50) NOT NULL,
        parent_email VARCHAR(255),
        address TEXT,
        attendance_percentage NUMERIC(5, 2) DEFAULT 96.8,
        fee_status VARCHAR(50) DEFAULT 'paid',
        status VARCHAR(50) DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    // Fetch Green Valley School ID
    const inst = await client.query("SELECT id FROM institutions WHERE name = 'Green Valley School' LIMIT 1;");
    if (!inst.rows.length) {
      throw new Error("Green Valley School institution not found!");
    }
    const gvId = inst.rows[0].id;

    // Seed Riya Sharma (STF-2026-014) matching the user specification exactly
    await client.query("DELETE FROM institutional_staff WHERE institution_id = $1;", [gvId]);

    const riyaPersonal = {
      dob: '1992-08-18',
      gender: 'Female',
      blood_group: 'B+',
      emergency_contact: {
        name: 'Dr. Alok Sharma (Spouse)',
        relation: 'Spouse',
        phone: '+91 98765 88990'
      },
      address: 'Flat 402, Royal Palms Residency, Ludhiana, Punjab - 141001',
      languages: ['English', 'Hindi', 'Punjabi']
    };

    const riyaEmployment = {
      staff_id: 'STF-2026-014',
      designation: 'Mathematics Teacher',
      department: 'Mathematics',
      date_joined: '2023-06-12',
      date_joined_formatted: '12 June 2023',
      employment_type: 'Full-time',
      reporting_to: 'Principal (Dr. S. K. Roy)',
      probation_period: 'Completed (Confirmed Staff)',
      contract_duration: 'Permanent Tenure',
      work_shift: 'Morning (07:45 AM – 02:30 PM)',
      total_experience: '6 Years'
    };

    const riyaAcademic = {
      staff_type: 'Teacher',
      classes_taught: ['Class 10 A', 'Class 10 B', 'Class 9 A', 'Class 11 Science (Applied Math)'],
      subjects: ['Higher Mathematics', 'Algebra & Geometry', 'Applied Statistics'],
      class_teacher_of: 'Class 10 A (Room 204)',
      periods_per_week: 26,
      weekly_workload_hours: '32 Hours',
      examination_duties: 'Chief Invigilator (Term 1 Midterms) & Senior Evaluator (CBSE Math)',
      timetable: [
        { day: 'Monday', time: '09:00 AM', subject: 'Math', class: 'Class 10 A', room: '204' },
        { day: 'Monday', time: '11:00 AM', subject: 'Geometry', class: 'Class 9 A', room: '201' },
        { day: 'Tuesday', time: '10:00 AM', subject: 'Math', class: 'Class 10 B', room: '205' },
        { day: 'Wednesday', time: '09:00 AM', subject: 'Applied Math', class: 'Class 11 Science', room: '302' },
        { day: 'Thursday', time: '10:00 AM', subject: 'Math', class: 'Class 10 A', room: '204' },
        { day: 'Friday', time: '11:00 AM', subject: 'Math Problem Solving', class: 'Class 10 A', room: '204' }
      ]
    };

    const riyaAttendance = {
      overall_percentage: 97.4,
      present_days: 22,
      total_working_days: 23,
      absent_days: 1,
      late_arrivals: 0,
      monthly_summary: [
        { month: 'November 2026', present: 22, absent: 1, rate: '95.6%' },
        { month: 'October 2026', present: 24, absent: 0, rate: '100%' },
        { month: 'September 2026', present: 23, absent: 1, rate: '96.2%' }
      ],
      recent_punches: [
        { date: '19 Nov 2026', check_in: '07:42 AM', check_out: '02:35 PM', status: 'On-time' },
        { date: '18 Nov 2026', check_in: '07:40 AM', check_out: '02:32 PM', status: 'On-time' },
        { date: '17 Nov 2026', check_in: '07:44 AM', check_out: '02:30 PM', status: 'On-time' }
      ]
    };

    const riyaLeave = {
      casual_leave_balance: 8,
      medical_leave_balance: 10,
      earned_leave_balance: 14,
      total_taken_this_year: 3,
      pending_request: null,
      recent_applications: [
        {
          id: 'LV-2026-081',
          type: 'Casual Leave',
          dates: '04 Nov 2026',
          days: 1,
          reason: 'Family domestic commitment',
          status: 'Approved',
          approved_by: 'Principal',
          substitute: 'Mr. Rajesh Verma (Class 10 A substitution)'
        }
      ]
    };

    const riyaSalary = {
      monthly_gross: 45000,
      base_salary: 32000,
      hra: 8000,
      travel_allowance: 3000,
      special_allowance: 2000,
      pf_deduction: 3840,
      professional_tax: 200,
      net_salary: 40960,
      last_paid_date: '01 Nov 2026',
      payment_method: 'Direct Bank Transfer (HDFC Bank)',
      account_number: '•••• 4892',
      payslips: [
        { month: 'October 2026', amount: '₹40,960', status: 'Paid', date: '01 Nov 2026' },
        { month: 'September 2026', amount: '₹40,960', status: 'Paid', date: '01 Oct 2026' },
        { month: 'August 2026', amount: '₹40,960', status: 'Paid', date: '01 Sep 2026' }
      ]
    };

    const riyaDocuments = [
      { name: 'M.Sc Mathematics Degree Certificate', type: 'Education', verified: true, size: '2.4 MB', upload_date: '12 Jun 2023' },
      { name: 'B.Ed Teaching Licensure & Accreditation', type: 'Certification', verified: true, size: '1.8 MB', upload_date: '12 Jun 2023' },
      { name: 'Appointment Letter & Service Contract', type: 'Legal', verified: true, size: '940 KB', upload_date: '15 Jun 2023' },
      { name: 'National ID & Aadhaar Card Verification', type: 'Identity', verified: true, size: '620 KB', upload_date: '12 Jun 2023' }
    ];

    const riyaPerformance = {
      annual_rating: '4.9 / 5.0 (Outstanding)',
      achievements: [
        '100% Class 10 Board exam pass rate in Mathematics (Batch of 2025-26)',
        'Awarded Teacher of the Year (STEM Excellence) in 2025',
        'Organized District Inter-School Math Olympiad'
      ],
      student_feedback_score: '96% Positive',
      certifications: [
        'CBSE Senior Secondary Pedagogical Training (2024)',
        'Advanced Calculus & Analytical Thinking Educator Badge (2025)'
      ],
      warnings: []
    };

    const riyaAccount = {
      login_username: 'riya.sharma@greenvalley.edu.in',
      assigned_role: 'Teacher & Class Coordinator',
      portal_status: 'Active',
      two_factor_auth: 'Enabled',
      last_login: 'Today at 07:44 AM',
      ip_logged: '103.24.12.44 (School Wi-Fi)'
    };

    const riyaHistory = [
      { date: '12 June 2023', event: 'Joined Green Valley School as Mathematics Teacher' },
      { date: '15 Dec 2023', event: 'Probation completed and confirmed permanent faculty' },
      { date: '01 April 2024', event: 'Assigned Class Teacher responsibility for Class 10 A' },
      { date: '01 April 2025', event: 'Salary revised to ₹45,000/mo following annual appraisal' }
    ];

    await client.query(`
      INSERT INTO institutional_staff (
        institution_id, staff_code, full_name, email, phone, designation, staff_type,
        department, employment_type, date_joined, reporting_to, status, monthly_salary,
        personal_details, employment_details, academic_duties, attendance_stats,
        leave_details, salary_payroll, documents, performance, account_access, career_history
      ) VALUES (
        $1, 'STF-2026-014', 'Riya Sharma', 'riya.sharma@greenvalley.edu.in', '+91 98765 12345',
        'Mathematics Teacher', 'Teacher', 'Mathematics', 'Full-time', '2023-06-12',
        'Principal', 'active', 45000.00,
        $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
      );
    `, [
      gvId,
      JSON.stringify(riyaPersonal),
      JSON.stringify(riyaEmployment),
      JSON.stringify(riyaAcademic),
      JSON.stringify(riyaAttendance),
      JSON.stringify(riyaLeave),
      JSON.stringify(riyaSalary),
      JSON.stringify(riyaDocuments),
      JSON.stringify(riyaPerformance),
      JSON.stringify(riyaAccount),
      JSON.stringify(riyaHistory)
    ]);

    // Seed Aarav Patel (STU-2026-089)
    await client.query("DELETE FROM institutional_students WHERE institution_id = $1;", [gvId]);
    await client.query(`
      INSERT INTO institutional_students (
        institution_id, student_code, full_name, class_grade, section, roll_number,
        dob, gender, parent_name, parent_phone, parent_email, address,
        attendance_percentage, fee_status, status
      ) VALUES (
        $1, 'STU-2026-089', 'Aarav Patel', 'Class 10', 'A', '14',
        '2011-04-15', 'Male', 'Rajesh Patel', '+91 98123 77889', 'rajesh.patel@gmail.com',
        '42 Civil Lines, Urban Estate, Ludhiana, Punjab - 141001',
        96.8, 'paid', 'active'
      );
    `, [gvId]);

    console.log('Seeded Riya Sharma (Staff) and Aarav Patel (Student) in Supabase!');
  } catch (err) {
    console.error('Migration error:', err);
  } finally {
    await client.end();
  }
}

setupStaffAndStudents();
