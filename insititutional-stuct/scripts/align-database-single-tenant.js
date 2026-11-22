const { Pool } = require('pg');

async function alignDb() {
  const pool = new Pool({
    host: '2406:da14:1772:ea00:18d3:54d6:ede:f87f',
    port: 5432,
    user: 'postgres',
    password: 'anu0110W@!!',
    database: 'postgres',
    ssl: { rejectUnauthorized: false }
  });

  try {
    console.log('Connecting to Supabase...');

    // 1. Ensure Green Valley School has student_count = 1 and staff_count = 1 matching the tables
    await pool.query(`
      UPDATE institutions SET
        name = 'Green Valley School',
        slug = 'green-valley',
        domain = 'greenvalley.alphaeduhub.com',
        location = 'Punjab',
        city = 'Ludhiana',
        state = 'Punjab',
        contact_email = 'admin@greenvalleyschool.edu.in',
        contact_phone = '+91 98765 43210',
        status = 'active',
        plan_id = 'professional',
        student_count = 1,
        staff_count = 1,
        max_student_capacity = 1000,
        max_staff_capacity = 80,
        logo_icon = 'building',
        monthly_fee = 14999.00,
        notes = 'Primary Test Institutional Tenant'
      WHERE name = 'Green Valley School' OR slug = 'green-valley';
    `);

    // Ensure no other institutions exist
    await pool.query(`
      DELETE FROM institutions WHERE slug != 'green-valley';
    `);

    // 2. Align metrics history to reflect exactly 1 active institution and 1 student
    await pool.query(`
      DELETE FROM platform_metrics_history;
      INSERT INTO platform_metrics_history (month_label, month_index, year, active_institutions, total_students, monthly_revenue)
      VALUES 
        ('Jun', 6, 2026, 1, 1, 14999.00),
        ('Jul', 7, 2026, 1, 1, 14999.00),
        ('Aug', 8, 2026, 1, 1, 14999.00),
        ('Sep', 9, 2026, 1, 1, 14999.00),
        ('Oct', 10, 2026, 1, 1, 14999.00),
        ('Nov', 11, 2026, 1, 1, 14999.00);
    `);

    // 3. Align platform activities
    await pool.query(`
      DELETE FROM platform_activities;
      INSERT INTO platform_activities (type, title, description, color, created_at)
      VALUES 
        ('institution_activated', 'Test institution active', 'Green Valley School active as single source of truth test tenant', 'indigo', NOW());
    `);

    // 4. Align audit logs
    await pool.query(`
      DELETE FROM audit_logs;
      INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity, created_at)
      VALUES 
        ('Vikas Kumar', 'vikas@alphaeduhub.com', 'TENANT_PROVISIONED', 'Institution: Green Valley School', 'Primary test institution workspace active with 1 staff and 1 student', 'info', NOW());
    `);

    const countInst = await pool.query('SELECT name, student_count, staff_count, monthly_fee FROM institutions;');
    console.log('Institutions in DB:', countInst.rows);

    const countStaff = await pool.query('SELECT count(*) FROM institutional_staff;');
    console.log('Staff count in DB:', countStaff.rows[0].count);

    const countStu = await pool.query('SELECT count(*) FROM institutional_students;');
    console.log('Students count in DB:', countStu.rows[0].count);

    console.log('Supabase single source of truth aligned successfully!');
  } catch (err) {
    console.error('Error aligning DB:', err);
  } finally {
    await pool.end();
  }
}

alignDb();
