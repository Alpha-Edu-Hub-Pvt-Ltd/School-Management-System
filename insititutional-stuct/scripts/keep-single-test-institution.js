const { Client } = require('pg');

async function cleanup() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:anu0110W%40%21%21@db.yfqklviecoirahttyhul.supabase.co:5432/postgres',
    ssl: { rejectUnauthorized: false }
  });

  try {
    console.log('Connecting to Supabase...');
    await client.connect();

    // 1. Remove all institutions except Green Valley School
    await client.query(`
      DELETE FROM institutions WHERE name != 'Green Valley School';
    `);

    // Ensure Green Valley School is set up as the single clean test institution
    await client.query(`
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
        student_count = 850,
        staff_count = 54,
        max_student_capacity = 1200,
        max_staff_capacity = 90,
        logo_icon = 'leaf',
        monthly_fee = 14999.00,
        notes = 'Primary Test Institutional Tenant'
      WHERE name = 'Green Valley School';
    `);

    const countRes = await client.query('SELECT count(*) FROM institutions;');
    console.log('Institutions remaining:', countRes.rows[0].count);

    // 2. Clean activities
    await client.query(`
      DELETE FROM platform_activities;
      INSERT INTO platform_activities (type, title, description, color, created_at)
      VALUES 
        ('institution_activated', 'Test institution active', 'Green Valley School provisioned as primary test tenant', 'green', NOW() - INTERVAL '1 hour');
    `);

    // 3. Clean audit logs
    await client.query(`
      DELETE FROM audit_logs;
      INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity, created_at)
      VALUES 
        ('Vikas Kumar', 'vikas@alphaeduhub.com', 'TENANT_PROVISIONED', 'Institution: Green Valley School', 'Primary test institution workspace active', 'info', NOW() - INTERVAL '1 hour');
    `);

    // 4. Update growth history to reflect test institution
    await client.query(`
      DELETE FROM platform_metrics_history;
      INSERT INTO platform_metrics_history (month_label, month_index, year, active_institutions, total_students, monthly_revenue)
      VALUES 
        ('Jun', 6, 2026, 1, 850, 14999.00),
        ('Jul', 7, 2026, 1, 850, 14999.00),
        ('Aug', 8, 2026, 1, 850, 14999.00),
        ('Sep', 9, 2026, 1, 850, 14999.00),
        ('Oct', 10, 2026, 1, 850, 14999.00),
        ('Nov', 11, 2026, 1, 850, 14999.00);
    `);

    console.log('Database cleaned: Only Green Valley School remains as the single test institution!');
  } catch (err) {
    console.error('Cleanup error:', err);
  } finally {
    await client.end();
  }
}

cleanup();
