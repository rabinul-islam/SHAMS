require('dotenv').config();
const bcrypt = require('bcryptjs');
const mysql = require('mysql2/promise');

/**
 * Seeds or updates SHAMS demo and directory accounts with real bcrypt password hashes.
 */
async function seedUsers() {
  const pool = mysql.createPool({
    host: process.env.DB_HOST || '127.0.0.1',
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || 'root',
    database: process.env.DB_NAME || 'shams_db',
  });

  const defaultPassword = process.env.SEED_PASSWORD || '1234';
  const passwordHash = await bcrypt.hash(defaultPassword, 10);

  const accounts = [
    // Admin
    [1,  4, null, 'System Admin',         'admin@shams.local',     '+8801700000001'],

    // Clerks
    [2,  3, 1,    'Front Desk Clerk',     'clerk@shams.local',     '+8801700000002'],
    [5,  3, 2,    'Nadia Sultana',        'clerk2@shams.local',    '+8801700000005'],
    [6,  3, 18,   'Kamrul Islam',         'clerk3@shams.local',    '+8801700000006'],

    // Doctors (20)
    [3,  2, 1,    'Dr. Ayesha Rahman',    'doctor@shams.local',    '+8801700000003'],
    [7,  2, 2,    'Dr. Mahmudul Hasan',   'doctor2@shams.local',   '+8801700000007'],
    [8,  2, 3,    'Dr. Tanvir Ahmed',     'doctor3@shams.local',   '+8801700000008'],
    [9,  2, 4,    'Dr. Farhana Akter',    'doctor4@shams.local',   '+8801700000009'],
    [10, 2, 5,    'Dr. Rafiqul Karim',    'doctor5@shams.local',   '+8801700000010'],
    [11, 2, 6,    'Dr. Shirin Jahan',     'doctor6@shams.local',   '+8801700000011'],
    [12, 2, 7,    'Dr. Nusrat Chowdhury', 'doctor7@shams.local',   '+8801700000012'],
    [13, 2, 8,    'Dr. Imran Hossain',    'doctor8@shams.local',   '+8801700000013'],
    [14, 2, 9,    'Dr. Samira Kabir',     'doctor9@shams.local',   '+8801700000014'],
    [15, 2, 10,   'Dr. Zahidul Alam',     'doctor10@shams.local',  '+8801700000015'],
    [16, 2, 11,   'Dr. Ashraful Haque',   'doctor11@shams.local',  '+8801700000016'],
    [17, 2, 12,   'Dr. Meherun Nesa',     'doctor12@shams.local',  '+8801700000017'],
    [18, 2, 13,   'Dr. Sajjadur Rahman',  'doctor13@shams.local',  '+8801700000018'],
    [19, 2, 14,   'Dr. Tasnim Ferdous',   'doctor14@shams.local',  '+8801700000019'],
    [20, 2, 15,   'Dr. Mizanur Rahman',   'doctor15@shams.local',  '+8801700000020'],
    [21, 2, 16,   'Dr. Rubina Yasmin',    'doctor16@shams.local',  '+8801700000021'],
    [22, 2, 17,   'Dr. Arifur Zaman',     'doctor17@shams.local',  '+8801700000022'],
    [23, 2, 18,   'Dr. Shakil Mahmud',    'doctor18@shams.local',  '+8801700000023'],
    [24, 2, 19,   'Dr. Maliha Islam',     'doctor19@shams.local',  '+8801700000024'],
    [25, 2, 20,   'Dr. Faisal Siddiqui',  'doctor20@shams.local',  '+8801700000025'],

    // Patients (20)
    [4,  1, null, 'Tariq Hasan',          'patient@shams.local',   '+8801700000004'],
    [26, 1, null, 'Anika Tabassum',       'patient2@shams.local',  '+8801711000002'],
    [27, 1, null, 'Rashedul Bari',        'patient3@shams.local',  '+8801711000003'],
    [28, 1, null, 'Sadia Afrin',          'patient4@shams.local',  '+8801711000004'],
    [29, 1, null, 'Naimur Rahman',        'patient5@shams.local',  '+8801711000005'],
    [30, 1, null, 'Tanjina Haque',        'patient6@shams.local',  '+8801711000006'],
    [31, 1, null, 'Mehedi Hasan',         'patient7@shams.local',  '+8801711000007'],
    [32, 1, null, 'Ruma Akter',           'patient8@shams.local',  '+8801711000008'],
    [33, 1, null, 'Habibul Bashar',       'patient9@shams.local',  '+8801711000009'],
    [34, 1, null, 'Sumaiya Khatun',       'patient10@shams.local', '+8801711000010'],
    [35, 1, null, 'Rakibul Islam',        'patient11@shams.local', '+8801711000011'],
    [36, 1, null, 'Jannatul Ferdous',     'patient12@shams.local', '+8801711000012'],
    [37, 1, null, 'Sohag Mia',            'patient13@shams.local', '+8801711000013'],
    [38, 1, null, 'Ishrat Jahan',         'patient14@shams.local', '+8801711000014'],
    [39, 1, null, 'Arif Hossain',         'patient15@shams.local', '+8801711000015'],
    [40, 1, null, 'Fariha Nasrin',        'patient16@shams.local', '+8801711000016'],
    [41, 1, null, 'Shuvo Das',            'patient17@shams.local', '+8801711000017'],
    [42, 1, null, 'Lamia Rahman',         'patient18@shams.local', '+8801711000018'],
    [43, 1, null, 'Kawsar Ahmed',         'patient19@shams.local', '+8801711000019'],
    [44, 1, null, 'Mim Chowdhury',        'patient20@shams.local', '+8801711000020'],
  ];

  for (const [id, roleId, deptId, fullName, email, phone] of accounts) {
    await pool.execute(
      `INSERT INTO users (id, role_id, department_id, full_name, email, phone, password_hash, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), is_active = 1`,
      [id, roleId, deptId, fullName, email, phone, passwordHash]
    );
  }

  console.log(`Seeded ${accounts.length} SHAMS accounts (password: ${defaultPassword}).`);
  await pool.end();
}

seedUsers().catch((err) => {
  console.error('Failed to seed users:', err);
  process.exit(1);
});
