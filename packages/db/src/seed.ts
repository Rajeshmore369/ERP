import bcrypt from 'bcrypt';
import { ownerPool, closePools } from './connection.js';

export async function seedDemoColleges(): Promise<void> {
  const client = await ownerPool.connect();
  try {
    console.log('Seeding Campus ERP demo platform data...');

    // 1. Seed Platform Operator
    await client.query(`
      INSERT INTO platform_operator (email, full_name, role, is_active)
      VALUES ('operator@platform.local', 'Platform Superadmin', 'owner', true)
      ON CONFLICT (email) DO NOTHING
    `);

    // 2. Demo College A: Autonomous College
    const colleges = [
      {
        code: 'demo_auto',
        name: 'Demo Autonomous Institute of Technology',
        type: 'autonomous_college',
        affiliation: 'Autonomous - Affiliated to State Technological University',
        host: 'demo-auto.localhost',
        adminEmail: 'admin@demo-auto.edu',
        adminFirst: 'Aarav',
        adminLast: 'Sharma',
        deptCode: 'CSE',
        deptName: 'Computer Science & Engineering',
        progCode: 'BTECH-CSE',
        progName: 'Bachelor of Technology in Computer Science',
      },
      {
        code: 'demo_aff',
        name: 'Demo Affiliated Arts & Science College',
        type: 'affiliated_college',
        affiliation: 'Affiliated to National Central University',
        host: 'demo-aff.localhost',
        adminEmail: 'admin@demo-aff.edu',
        adminFirst: 'Priya',
        adminLast: 'Patel',
        deptCode: 'IT',
        deptName: 'Information Technology',
        progCode: 'BSC-IT',
        progName: 'Bachelor of Science in Information Technology',
      },
    ];

    const defaultPasswordHash = await bcrypt.hash('Password@123', 10);

    for (const c of colleges) {
      console.log(`Seeding college: ${c.name} (${c.host})...`);

      // Institution
      const instRes = await client.query(`
        INSERT INTO institution (code, name, type, affiliation, status)
        VALUES ($1, $2, $3, $4, 'active')
        ON CONFLICT (code) DO UPDATE SET name = $2
        RETURNING id
      `, [c.code, c.name, c.type, c.affiliation]);
      const instId = instRes.rows[0].id;

      // Set current institution context so defaults and foreign keys resolve automatically
      await client.query("SELECT set_config('app.institution_id', $1, false)", [instId.toString()]);

      // Tenant Domain
      await client.query(`
        INSERT INTO tenant_domain (institution_id, hostname, is_primary)
        VALUES ($1, $2, true)
        ON CONFLICT (hostname) DO NOTHING
      `, [instId, c.host]);

      // Institution Profile
      await client.query(`
        INSERT INTO institution_profile (institution_id, email, phone)
        VALUES ($1, $2, '+91 9876543210')
        ON CONFLICT (institution_id) DO NOTHING
      `, [instId, c.adminEmail]);

      // Academic Year
      const currentYear = new Date().getFullYear();
      const ayRes = await client.query(`
        INSERT INTO academic_year (institution_id, label, starts_on, ends_on, is_current)
        VALUES ($1, $2, $3, $4, true)
        ON CONFLICT (institution_id, label) DO UPDATE SET is_current = true
        RETURNING id
      `, [instId, `${currentYear}-${(currentYear + 1).toString().slice(-2)}`, `${currentYear}-06-01`, `${currentYear + 1}-05-31`]);
      const ayId = ayRes.rows[0].id;

      // Term
      const termRes = await client.query(`
        INSERT INTO term (academic_year_id, name, seq, starts_on, ends_on)
        VALUES ($1, 'Semester 1', 1, $2, $3)
        RETURNING id
      `, [ayId, `${currentYear}-06-01`, `${currentYear}-11-30`]);
      const termId = termRes.rows[0].id;

      // Department
      const deptRes = await client.query(`
        INSERT INTO department (institution_id, code, name, kind)
        VALUES ($1, $2, $3, 'academic')
        ON CONFLICT (institution_id, code) DO UPDATE SET name = $3
        RETURNING id
      `, [instId, c.deptCode, c.deptName]);
      const deptId = deptRes.rows[0].id;

      // Program
      const progRes = await client.query(`
        INSERT INTO program (department_id, code, name, level, duration_terms, sanctioned_intake)
        VALUES ($1, $2, $3, 'ug', 8, 120)
        RETURNING id
      `, [deptId, c.progCode, c.progName]);
      const progId = progRes.rows[0].id;

      // Batch
      const batchRes = await client.query(`
        INSERT INTO batch (program_id, start_year, end_year)
        VALUES ($1, $2, $3)
        RETURNING id
      `, [progId, currentYear, currentYear + 4]);
      const batchId = batchRes.rows[0].id;

      // Section
      const secRes = await client.query(`
        INSERT INTO section (batch_id, term_id, name)
        VALUES ($1, $2, 'Division A')
        RETURNING id
      `, [batchId, termId]);
      const sectionId = secRes.rows[0].id;

      // College Admin Person & User
      const personRes = await client.query(`
        INSERT INTO person (first_name, last_name, email, phone)
        VALUES ($1, $2, $3, '+91 9999900001')
        RETURNING id
      `, [c.adminFirst, c.adminLast, c.adminEmail]);
      const personId = personRes.rows[0].id;

      const userRes = await client.query(`
        INSERT INTO app_user (person_id, username, password_hash, status)
        VALUES ($1, $2, $3, 'active')
        RETURNING id
      `, [personId, c.adminEmail, defaultPasswordHash]);
      const userId = userRes.rows[0].id;

      // Roles
      const roleRes = await client.query(`
        INSERT INTO role (code, name)
        VALUES ('college_admin', 'College admin')
        ON CONFLICT (institution_id, code) DO UPDATE SET name = 'College admin'
        RETURNING id
      `);
      const roleId = roleRes.rows[0]?.id;
      if (roleId) {
        await client.query(`
          INSERT INTO user_role (user_id, role_id, scope_type)
          VALUES ($1, $2, 'institution')
        `, [userId, roleId]);
      }

      // Enable Core Modules
      const coreMods = await client.query('SELECT code FROM module_catalog WHERE is_core = true');
      for (const m of coreMods.rows) {
        await client.query(`
          INSERT INTO tenant_module (module_code, enabled)
          VALUES ($1, true)
          ON CONFLICT (institution_id, module_code) DO UPDATE SET enabled = true
        `, [m.code]);
      }

      // Seed 5 Faculty
      for (let i = 1; i <= 5; i++) {
        const facEmail = `faculty${i}@${c.code}.edu`;
        const pRes = await client.query(`
          INSERT INTO person (first_name, last_name, email, phone)
          VALUES ('Faculty', 'Member ' || $1, $2, '+91 988880000' || $1)
          RETURNING id
        `, [i, facEmail]);
        const fPersonId = pRes.rows[0].id;

        await client.query(`
          INSERT INTO employee (person_id, employee_code, department_id, designation, staff_type, joined_on)
          VALUES ($1, $2, $3, 'Assistant Professor', 'teaching', CURRENT_DATE)
        `, [fPersonId, `EMP-${c.code.toUpperCase()}-${100 + i}`, deptId]);

        await client.query(`
          INSERT INTO app_user (person_id, username, password_hash, status)
          VALUES ($1, $2, $3, 'active')
        `, [fPersonId, facEmail, defaultPasswordHash]);
      }

      // Seed 10 Students
      for (let i = 1; i <= 10; i++) {
        const sEmail = `student${i}@${c.code}.edu`;
        const sRes = await client.query(`
          INSERT INTO person (first_name, last_name, email, phone)
          VALUES ('Student', $1::text, $2, '+91 97777000' || LPAD($1::text, 2, '0'))
          RETURNING id
        `, [i, sEmail]);
        const sPersonId = sRes.rows[0].id;

        const studRes = await client.query(`
          INSERT INTO student (person_id, admission_no, category, status)
          VALUES ($1, $2, 'general', 'active')
          RETURNING id
        `, [sPersonId, `ADM-${c.code.toUpperCase()}-${202600 + i}`]);
        const studentId = studRes.rows[0].id;

        await client.query(`
          INSERT INTO student_enrollment (student_id, section_id, roll_no, status)
          VALUES ($1, $2, $3, 'active')
        `, [studentId, sectionId, `R-${100 + i}`]);

        await client.query(`
          INSERT INTO app_user (person_id, username, password_hash, status)
          VALUES ($1, $2, $3, 'active')
        `, [sPersonId, sEmail, defaultPasswordHash]);
      }

      // Seed default lookup_values for this college
      const defaultLookups = [
        { list: 'designation', code: 'asst_prof', label: 'Assistant Professor' },
        { list: 'designation', code: 'assoc_prof', label: 'Associate Professor' },
        { list: 'designation', code: 'prof', label: 'Professor' },
        { list: 'caste_category', code: 'general', label: 'General / Open' },
        { list: 'caste_category', code: 'obc', label: 'Other Backward Class' },
        { list: 'caste_category', code: 'sc', label: 'Scheduled Caste' },
        { list: 'caste_category', code: 'st', label: 'Scheduled Tribe' },
        { list: 'payment_mode', code: 'online_razorpay', label: 'Online Payment (Razorpay)' },
        { list: 'payment_mode', code: 'upi', label: 'UPI / QR' },
        { list: 'payment_mode', code: 'challan_bank', label: 'Bank Challan' },
      ];

      for (const l of defaultLookups) {
        await client.query(`
          INSERT INTO lookup_value (institution_id, list_code, code, label, is_active)
          VALUES ($1, $2, $3, $4, true)
          ON CONFLICT DO NOTHING
        `, [instId, l.list, l.code, l.label]);
      }
    }

    console.log('Demo colleges seeded successfully: demo-auto.localhost and demo-aff.localhost');
  } finally {
    client.release();
  }
}

if (process.argv[1]?.includes('seed')) {
  seedDemoColleges()
    .then(() => closePools())
    .catch((err) => {
      console.error('Seeding failed:', err);
      process.exit(1);
    });
}
