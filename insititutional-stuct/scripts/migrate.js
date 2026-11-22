const { Client } = require('pg');

async function migrate() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:anu0110W%40%21%21@db.yfqklviecoirahttyhul.supabase.co:5432/postgres',
    ssl: { rejectUnauthorized: false }
  });

  try {
    console.log('Connecting to Supabase PostgreSQL...');
    await client.connect();

    console.log('Creating tables...');

    await client.query(`
      CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

      -- 1. Subscription Plans
      CREATE TABLE IF NOT EXISTS subscription_plans (
        id VARCHAR(50) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        monthly_price NUMERIC(10, 2) NOT NULL,
        student_limit INTEGER NOT NULL,
        staff_limit INTEGER NOT NULL,
        description TEXT,
        features JSONB DEFAULT '[]'::jsonb,
        is_active BOOLEAN DEFAULT true,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- 2. Institutions
      CREATE TABLE IF NOT EXISTS institutions (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        name VARCHAR(255) NOT NULL,
        slug VARCHAR(100) UNIQUE NOT NULL,
        domain VARCHAR(255),
        location VARCHAR(100) NOT NULL,
        city VARCHAR(100),
        state VARCHAR(100),
        contact_email VARCHAR(255),
        contact_phone VARCHAR(50),
        status VARCHAR(50) DEFAULT 'active', -- 'active', 'pending', 'inactive', 'suspended'
        plan_id VARCHAR(50) REFERENCES subscription_plans(id),
        student_count INTEGER DEFAULT 0,
        staff_count INTEGER DEFAULT 0,
        max_student_capacity INTEGER DEFAULT 1000,
        max_staff_capacity INTEGER DEFAULT 100,
        logo_icon VARCHAR(50) DEFAULT 'school',
        monthly_fee NUMERIC(10, 2) DEFAULT 0,
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- 3. Billing & Invoices
      CREATE TABLE IF NOT EXISTS subscriptions_billing (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        institution_id UUID REFERENCES institutions(id) ON DELETE CASCADE,
        invoice_number VARCHAR(50) UNIQUE,
        plan_id VARCHAR(50) REFERENCES subscription_plans(id),
        amount NUMERIC(10, 2) NOT NULL,
        status VARCHAR(50) DEFAULT 'paid', -- 'paid', 'pending', 'overdue'
        billing_date TIMESTAMPTZ DEFAULT NOW(),
        due_date TIMESTAMPTZ,
        paid_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- 4. Platform Activity Timeline
      CREATE TABLE IF NOT EXISTS platform_activities (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        type VARCHAR(100) NOT NULL,
        title VARCHAR(255) NOT NULL,
        description TEXT,
        color VARCHAR(50) DEFAULT 'blue', -- 'purple', 'blue', 'green', 'amber', 'rose'
        institution_id UUID REFERENCES institutions(id) ON DELETE SET NULL,
        metadata JSONB DEFAULT '{}'::jsonb,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- 5. Audit & Security Logs
      CREATE TABLE IF NOT EXISTS audit_logs (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        actor_name VARCHAR(100) DEFAULT 'Vikas Kumar',
        actor_email VARCHAR(255) DEFAULT 'vikas@alphaeduhub.com',
        action VARCHAR(100) NOT NULL,
        entity VARCHAR(100) NOT NULL,
        entity_id VARCHAR(100),
        details TEXT,
        ip_address VARCHAR(50) DEFAULT '103.24.12.89',
        severity VARCHAR(20) DEFAULT 'info', -- 'info', 'warning', 'critical'
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      -- 6. Growth / Metrics History (for chart)
      CREATE TABLE IF NOT EXISTS platform_metrics_history (
        id SERIAL PRIMARY KEY,
        month_label VARCHAR(20) NOT NULL,
        month_index INTEGER NOT NULL,
        year INTEGER NOT NULL,
        active_institutions INTEGER NOT NULL,
        total_students INTEGER NOT NULL,
        monthly_revenue NUMERIC(12, 2) NOT NULL
      );

      -- 7. System Health Status
      CREATE TABLE IF NOT EXISTS platform_system_health (
        id SERIAL PRIMARY KEY,
        service_name VARCHAR(100) NOT NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'healthy', -- 'healthy', 'degraded', 'operational'
        latency_ms INTEGER DEFAULT 24,
        uptime_percentage NUMERIC(5, 2) DEFAULT 99.98,
        last_checked TIMESTAMPTZ DEFAULT NOW()
      );

      -- 8. Platform Users / Admins
      CREATE TABLE IF NOT EXISTS platform_users (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        full_name VARCHAR(100) NOT NULL,
        email VARCHAR(255) UNIQUE NOT NULL,
        role VARCHAR(50) DEFAULT 'super_admin',
        avatar_initials VARCHAR(10) DEFAULT 'VK',
        last_active TIMESTAMPTZ DEFAULT NOW(),
        status VARCHAR(20) DEFAULT 'active',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    console.log('Tables created. Checking seed data...');

    // Seed Subscription Plans
    await client.query(`
      INSERT INTO subscription_plans (id, name, monthly_price, student_limit, staff_limit, description)
      VALUES 
        ('starter', 'Starter', 4999.00, 500, 40, 'Basic institutional management suite'),
        ('growth', 'Growth', 8999.00, 1000, 80, 'Intermediate package for growing schools'),
        ('professional', 'Professional', 14999.00, 2500, 180, 'Full feature access with high capacity'),
        ('enterprise', 'Enterprise', 24999.00, 6000, 400, 'Custom capacity, priority SLA and dedicated infrastructure')
      ON CONFLICT (id) DO UPDATE SET 
        name = EXCLUDED.name,
        monthly_price = EXCLUDED.monthly_price;
    `);

    // Seed Platform Users
    await client.query(`
      INSERT INTO platform_users (full_name, email, role, avatar_initials, status)
      VALUES 
        ('Vikas Kumar', 'vikas@alphaeduhub.com', 'super_admin', 'VK', 'active'),
        ('Ananya Sharma', 'ananya@alphaeduhub.com', 'admin', 'AS', 'active'),
        ('Rajesh Patel', 'rajesh@alphaeduhub.com', 'support_lead', 'RP', 'active')
      ON CONFLICT (email) DO NOTHING;
    `);

    // Seed Metrics History (matching the chart: Jun: 13, Jul: 15, Aug: 18, Sep: 19, Oct: 21, Nov: 24)
    await client.query(`
      DELETE FROM platform_metrics_history;
      INSERT INTO platform_metrics_history (month_label, month_index, year, active_institutions, total_students, monthly_revenue)
      VALUES 
        ('Jun', 6, 2026, 13, 6800, 145000.00),
        ('Jul', 7, 2026, 15, 7950, 168000.00),
        ('Aug', 8, 2026, 18, 9200, 192000.00),
        ('Sep', 9, 2026, 19, 9850, 205000.00),
        ('Oct', 10, 2026, 21, 10900, 221000.00),
        ('Nov', 11, 2026, 24, 12480, 240000.00);
    `);

    // Seed System Health
    await client.query(`
      DELETE FROM platform_system_health;
      INSERT INTO platform_system_health (service_name, status, latency_ms, uptime_percentage)
      VALUES 
        ('API Gateway & Edge Network', 'healthy', 18, 99.99),
        ('PostgreSQL Multi-Tenant DB', 'healthy', 22, 99.98),
        ('Authentication & RBAC', 'healthy', 15, 100.00),
        ('Storage Engine & Assets', 'healthy', 31, 99.95),
        ('Audit Log & Event Pipeline', 'healthy', 19, 99.99);
    `);

    // Seed Institutions (including the 3 shown in screenshot, plus more to reach 24 total)
    const instCount = await client.query('SELECT count(*) FROM institutions');
    if (parseInt(instCount.rows[0].count) === 0) {
      console.log('Seeding institutions...');
      await client.query(`
        INSERT INTO institutions (name, slug, domain, location, city, state, contact_email, contact_phone, status, plan_id, student_count, staff_count, max_student_capacity, max_staff_capacity, logo_icon, monthly_fee)
        VALUES 
          ('Green Valley School', 'green-valley', 'greenvalley.alphaeduhub.com', 'Punjab', 'Ludhiana', 'Punjab', 'admin@greenvalleyschool.edu.in', '+91 98765 43210', 'active', 'professional', 850, 62, 1200, 90, 'leaf', 14999.00),
          ('Bright Future Academy', 'bright-future', 'brightfuture.alphaeduhub.com', 'Punjab', 'Amritsar', 'Punjab', 'info@brightfuture.ac.in', '+91 98123 45678', 'pending', 'growth', 620, 48, 800, 60, 'book', 8999.00),
          ('Sunrise Public School', 'sunrise-public', 'sunrisepublic.alphaeduhub.com', 'Haryana', 'Gurugram', 'Haryana', 'contact@sunriseps.edu.in', '+91 99887 76655', 'active', 'professional', 1100, 78, 1500, 110, 'sun', 14999.00),
          ('St. Xavier International', 'st-xavier', 'stxavier.alphaeduhub.com', 'Delhi NCR', 'New Delhi', 'Delhi', 'office@stxavierdelhi.edu.in', '+91 98111 22334', 'active', 'enterprise', 1850, 120, 2500, 160, 'shield', 24999.00),
          ('Oakridge Global School', 'oakridge-global', 'oakridge.alphaeduhub.com', 'Chandigarh', 'Chandigarh', 'UT', 'principal@oakridge.edu.in', '+91 97777 88899', 'active', 'professional', 920, 65, 1200, 85, 'award', 14999.00),
          ('Heritage Model School', 'heritage-model', 'heritage.alphaeduhub.com', 'Punjab', 'Jalandhar', 'Punjab', 'heritage@model.ac.in', '+91 98760 11223', 'active', 'growth', 540, 42, 800, 60, 'landmark', 8999.00),
          ('Apex Science Academy', 'apex-science', 'apex.alphaeduhub.com', 'Haryana', 'Faridabad', 'Haryana', 'contact@apexacademy.in', '+91 98555 44332', 'active', 'growth', 710, 52, 900, 70, 'atom', 8999.00),
          ('Bloomdale Convent', 'bloomdale-convent', 'bloomdale.alphaeduhub.com', 'Himachal Pradesh', 'Shimla', 'HP', 'admin@bloomdale.edu.in', '+91 94180 12345', 'active', 'starter', 390, 31, 500, 45, 'flower', 4999.00),
          ('Silver Bells High', 'silver-bells', 'silverbells.alphaeduhub.com', 'Punjab', 'Patiala', 'Punjab', 'info@silverbells.edu.in', '+91 98722 33445', 'active', 'growth', 580, 44, 750, 55, 'bell', 8999.00),
          ('Pinnacle World School', 'pinnacle-world', 'pinnacle.alphaeduhub.com', 'Delhi NCR', 'Noida', 'UP', 'help@pinnacleworld.in', '+91 99990 12345', 'active', 'enterprise', 1650, 108, 2200, 140, 'mountain', 24999.00),
          ('Lotus Valley Memorial', 'lotus-valley', 'lotusvalley.alphaeduhub.com', 'Haryana', 'Karnal', 'Haryana', 'support@lotusvalley.ac.in', '+91 98120 98765', 'active', 'professional', 830, 58, 1100, 80, 'sparkles', 14999.00),
          ('Hill View Collegiate', 'hill-view', 'hillview.alphaeduhub.com', 'Uttarakhand', 'Dehradun', 'UK', 'registrar@hillview.edu.in', '+91 94120 54321', 'active', 'growth', 490, 38, 700, 50, 'compass', 8999.00),
          ('Cambridge Heights School', 'cambridge-heights', 'cambridgeheights.alphaeduhub.com', 'Punjab', 'Bathinda', 'Punjab', 'info@cambridgeheights.in', '+91 98144 55667', 'active', 'professional', 810, 55, 1000, 75, 'graduation-cap', 14999.00),
          ('Delhi Public Heritage', 'dph-heritage', 'dph.alphaeduhub.com', 'Delhi NCR', 'Rohini', 'Delhi', 'dph@heritage.edu.in', '+91 98100 11998', 'active', 'enterprise', 2100, 135, 2800, 180, 'building-2', 24999.00),
          ('Modern English Academy', 'modern-english', 'modernenglish.alphaeduhub.com', 'Haryana', 'Panipat', 'Haryana', 'modern@academy.in', '+91 98960 12345', 'pending', 'starter', 320, 26, 450, 35, 'library', 4999.00),
          ('Veda International School', 'veda-intl', 'veda.alphaeduhub.com', 'Rajasthan', 'Jaipur', 'Rajasthan', 'veda@school.edu.in', '+91 94140 33445', 'active', 'growth', 680, 49, 900, 65, 'feather', 8999.00),
          ('Springdale Public School', 'springdale-ps', 'springdale.alphaeduhub.com', 'Punjab', 'Mohali', 'Punjab', 'contact@springdalemohali.com', '+91 98788 99001', 'active', 'professional', 790, 56, 1000, 70, 'trees', 14999.00),
          ('Scholars Den High', 'scholars-den', 'scholarsden.alphaeduhub.com', 'Haryana', 'Ambala', 'Haryana', 'principal@scholarsden.in', '+91 98966 77889', 'active', 'starter', 410, 33, 550, 40, 'book-open', 4999.00),
          ('Wisdom Tree Academy', 'wisdom-tree', 'wisdomtree.alphaeduhub.com', 'Uttar Pradesh', 'Ghaziabad', 'UP', 'info@wisdomtree.in', '+91 98188 22334', 'pending', 'growth', 590, 41, 750, 55, 'tree-pine', 8999.00),
          ('Royal Oaks International', 'royal-oaks', 'royaloaks.alphaeduhub.com', 'Delhi NCR', 'Dwarka', 'Delhi', 'royaloaks@edu.in', '+91 98112 33445', 'active', 'enterprise', 1420, 96, 1800, 120, 'crown', 24999.00),
          ('City Montessori Academy', 'city-montessori', 'citymontessori.alphaeduhub.com', 'Punjab', 'Hoshiarpur', 'Punjab', 'city@montessori.ac.in', '+91 98761 44556', 'active', 'starter', 310, 24, 400, 35, 'pencil', 4999.00),
          ('National Valley School', 'national-valley', 'nationalvalley.alphaeduhub.com', 'Haryana', 'Rohtak', 'Haryana', 'admin@nationalvalley.in', '+91 98130 66778', 'pending', 'growth', 520, 37, 700, 50, 'flag', 8999.00),
          ('Holy Cross Convent', 'holy-cross', 'holycross.alphaeduhub.com', 'Himachal Pradesh', 'Dharamshala', 'HP', 'holycross@convent.edu.in', '+91 94181 99001', 'pending', 'starter', 280, 22, 400, 30, 'church', 4999.00),
          ('Global Tech High School', 'global-tech', 'globaltech.alphaeduhub.com', 'Chandigarh', 'Chandigarh', 'UT', 'info@globaltech.edu.in', '+91 97799 44332', 'active', 'professional', 860, 60, 1100, 80, 'globe', 14999.00);
      `);
      console.log('Seeded 24 institutions!');
    }

    // Seed Activities (matching the screenshot)
    await client.query(`
      DELETE FROM platform_activities;
      INSERT INTO platform_activities (type, title, description, color, created_at)
      VALUES 
        ('institution_registered', 'New institution registered', 'Bright Future Academy submitted a request', 'purple', NOW() - INTERVAL '12 minutes'),
        ('subscription_renewed', 'Subscription renewed', 'Green Valley School - Professional Plan', 'blue', NOW() - INTERVAL '48 minutes'),
        ('institution_activated', 'Institution activated', 'Sunrise Public School is now active', 'green', NOW() - INTERVAL '2 hours'),
        ('capacity_updated', 'Capacity limit increased', 'St. Xavier International upgraded to 2,500 students', 'blue', NOW() - INTERVAL '5 hours'),
        ('security_audit', 'Security audit completed', 'Zero unauthorized access attempts in last 24h', 'purple', NOW() - INTERVAL '8 hours'),
        ('invoice_generated', 'Monthly invoice settled', 'Oakridge Global School paid ₹14,999', 'green', NOW() - INTERVAL '14 hours');
    `);

    // Seed initial Audit logs
    await client.query(`
      DELETE FROM audit_logs;
      INSERT INTO audit_logs (actor_name, actor_email, action, entity, details, severity, created_at)
      VALUES 
        ('Vikas Kumar', 'vikas@alphaeduhub.com', 'INSTITUTION_ACTIVATED', 'Institution: Sunrise Public School', 'Changed status from pending to active', 'info', NOW() - INTERVAL '2 hours'),
        ('Vikas Kumar', 'vikas@alphaeduhub.com', 'CAPACITY_MODIFIED', 'Institution: St. Xavier International', 'Increased student capacity from 2000 to 2500', 'info', NOW() - INTERVAL '5 hours'),
        ('System Cron', 'system@alphaeduhub.com', 'SUBSCRIPTION_RENEWAL', 'Billing: Green Valley School', 'Automatic renewal for Professional tier successful', 'info', NOW() - INTERVAL '48 minutes'),
        ('Vikas Kumar', 'vikas@alphaeduhub.com', 'CONFIG_UPDATE', 'Platform Settings', 'Updated global session timeout to 12 hours', 'warning', NOW() - INTERVAL '1 day'),
        ('Security Engine', 'security@alphaeduhub.com', 'VULNERABILITY_SCAN', 'Network Layer', 'Automated security scan clean - 0 CVEs detected', 'info', NOW() - INTERVAL '2 days');
    `);

    console.log('Migration and initial data seeding completed successfully!');
  } catch (err) {
    console.error('Migration error:', err);
    process.exit(1);
  } finally {
    await client.end();
  }
}

migrate();
