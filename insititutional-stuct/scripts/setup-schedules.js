const { Client } = require('pg');

async function setup() {
  const client = new Client({
    connectionString: process.env.DATABASE_URL || 'postgresql://postgres:anu0110W%40%21%21@db.yfqklviecoirahttyhul.supabase.co:5432/postgres',
    ssl: { rejectUnauthorized: false }
  });

  try {
    await client.connect();

    await client.query(`
      CREATE TABLE IF NOT EXISTS institutional_schedules (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        institution_id UUID REFERENCES institutions(id) ON DELETE CASCADE,
        time_slot VARCHAR(50) NOT NULL,
        title VARCHAR(255) NOT NULL,
        subtitle VARCHAR(255),
        event_type VARCHAR(50) DEFAULT 'class',
        scheduled_date DATE DEFAULT CURRENT_DATE,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );

      CREATE TABLE IF NOT EXISTS institutional_notices (
        id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
        institution_id UUID REFERENCES institutions(id) ON DELETE CASCADE,
        title VARCHAR(255) NOT NULL,
        content TEXT NOT NULL,
        target_audience VARCHAR(50) DEFAULT 'all',
        priority VARCHAR(50) DEFAULT 'normal',
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
    `);

    const inst = await client.query("SELECT id FROM institutions WHERE name = 'Green Valley School' LIMIT 1;");
    if (inst.rows.length > 0) {
      const gvId = inst.rows[0].id;

      await client.query("DELETE FROM institutional_schedules WHERE institution_id = $1;", [gvId]);
      await client.query(`
        INSERT INTO institutional_schedules (institution_id, time_slot, title, subtitle, event_type)
        VALUES 
          ($1, '09:00 AM', 'Assembly', 'All Students', 'school'),
          ($1, '10:00 AM', 'Mathematics – Class 10 A', 'Room 204', 'class'),
          ($1, '11:00 AM', 'Science – Class 9 B', 'Room 201', 'class'),
          ($1, '01:00 PM', 'Staff Coordination Meeting', 'Conference Room', 'meeting');
      `, [gvId]);

      await client.query("DELETE FROM institutional_notices WHERE institution_id = $1;", [gvId]);
      await client.query(`
        INSERT INTO institutional_notices (institution_id, title, content, target_audience, priority)
        VALUES 
          ($1, 'Parent-Teacher Meeting', 'PTM will be held on 25 Nov (Saturday) from 9:00 AM to 1:00 PM.', 'parents', 'important'),
          ($1, 'Annual Day – Rehearsal Schedule', 'Rehearsals will start from 20 Nov. Please check the detailed schedule.', 'all', 'normal'),
          ($1, 'Fee Reminder', 'The last date for November fee payment is 25 Nov 2026.', 'parents', 'urgent');
      `, [gvId]);
    }

    console.log("Schedules and notices initialized in Supabase!");
  } catch (err) {
    console.error("Setup error:", err);
  } finally {
    await client.end();
  }
}

setup();
