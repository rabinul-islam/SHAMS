DROP DATABASE IF EXISTS shams_db;
CREATE DATABASE IF NOT EXISTS shams_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE shams_db;

-- =============================================================================
-- 1. CORE TABLES
-- =============================================================================
CREATE TABLE roles (
  id TINYINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(24) NOT NULL UNIQUE, -- PATIENT, DOCTOR, CLERK, ADMIN
  name VARCHAR(64) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE departments (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL UNIQUE,
  code VARCHAR(24) NOT NULL UNIQUE,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE users (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  role_id TINYINT UNSIGNED NOT NULL,
  department_id INT UNSIGNED NULL,
  full_name VARCHAR(140) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(32) NULL,
  password_hash VARCHAR(255) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_id) REFERENCES roles(id),
  CONSTRAINT fk_users_dept FOREIGN KEY (department_id) REFERENCES departments(id)
) ENGINE=InnoDB;

CREATE TABLE patient_profiles (
  user_id BIGINT UNSIGNED PRIMARY KEY,
  mrn VARCHAR(32) NOT NULL UNIQUE,
  date_of_birth DATE NULL,
  gender ENUM('MALE','FEMALE','OTHER') NULL,
  blood_group VARCHAR(8) NULL,
  address VARCHAR(255) NULL,
  emergency_contact VARCHAR(140) NULL,
  insurance_provider VARCHAR(120) NULL,
  insurance_policy_no VARCHAR(80) NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_patient_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE doctor_profiles (
  user_id BIGINT UNSIGNED PRIMARY KEY,
  specialty VARCHAR(120) NOT NULL,
  qualifications VARCHAR(255) NULL,
  languages VARCHAR(160) NULL,
  bio TEXT NULL,
  consultation_fee DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  rating DECIMAL(3,2) NOT NULL DEFAULT 4.80,
  experience_years TINYINT UNSIGNED NOT NULL DEFAULT 1,
  CONSTRAINT fk_doctor_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE doctor_shifts (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  doctor_id BIGINT UNSIGNED NOT NULL,
  day_of_week TINYINT UNSIGNED NOT NULL, -- 0=Sun..6=Sat
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  slot_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 15,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_shifts_doctor_day_active (doctor_id, day_of_week, is_active),
  UNIQUE KEY uq_doctor_shift_window (doctor_id, day_of_week, start_time, end_time),
  CONSTRAINT fk_shift_doctor FOREIGN KEY (doctor_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE appointments (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  patient_id BIGINT UNSIGNED NOT NULL,
  doctor_id BIGINT UNSIGNED NOT NULL,
  department_id INT UNSIGNED NOT NULL,
  shift_id BIGINT UNSIGNED NULL,
  slot_start DATETIME NOT NULL,
  visit_type ENUM('OPD','FOLLOW_UP','WALK_IN','TELE') NOT NULL DEFAULT 'OPD',
  status ENUM('SCHEDULED','CHECKED_IN','IN_CONSULTATION','COMPLETED','CANCELLED','NO_SHOW') NOT NULL DEFAULT 'SCHEDULED',
  token_code VARCHAR(24) NOT NULL UNIQUE,
  qr_payload VARCHAR(255) NOT NULL,
  notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_appt_doctor_slot (doctor_id, slot_start, status),
  INDEX idx_appt_slot_status (slot_start, status),
  CONSTRAINT fk_appt_patient FOREIGN KEY (patient_id) REFERENCES users(id),
  CONSTRAINT fk_appt_doctor FOREIGN KEY (doctor_id) REFERENCES users(id),
  CONSTRAINT fk_appt_dept FOREIGN KEY (department_id) REFERENCES departments(id),
  CONSTRAINT fk_appt_shift FOREIGN KEY (shift_id) REFERENCES doctor_shifts(id)
) ENGINE=InnoDB;

CREATE TABLE queue_entries (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  appointment_id BIGINT UNSIGNED NOT NULL UNIQUE,
  department_id INT UNSIGNED NOT NULL,
  doctor_id BIGINT UNSIGNED NOT NULL,
  token_code VARCHAR(24) NOT NULL,
  priority ENUM('NORMAL','URGENT') NOT NULL DEFAULT 'NORMAL',
  state ENUM('WAITING','CALLED','IN_CONSULTATION','SKIPPED','DONE') NOT NULL DEFAULT 'WAITING',
  called_at DATETIME NULL,
  completed_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_queue_dept_state (department_id, state),
  CONSTRAINT fk_queue_appt FOREIGN KEY (appointment_id) REFERENCES appointments(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE medical_records (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  patient_id BIGINT UNSIGNED NOT NULL,
  doctor_id BIGINT UNSIGNED NOT NULL,
  appointment_id BIGINT UNSIGNED NULL,
  diagnosis VARCHAR(255) NOT NULL,
  vitals_json JSON NULL,
  consultation_notes TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_emr_patient FOREIGN KEY (patient_id) REFERENCES users(id),
  CONSTRAINT fk_emr_doctor FOREIGN KEY (doctor_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE prescriptions (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  medical_record_id BIGINT UNSIGNED NOT NULL,
  patient_id BIGINT UNSIGNED NOT NULL,
  doctor_id BIGINT UNSIGNED NOT NULL,
  instructions TEXT NULL,
  status ENUM('PENDING','DISPENSED') NOT NULL DEFAULT 'PENDING',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_rx_record FOREIGN KEY (medical_record_id) REFERENCES medical_records(id)
) ENGINE=InnoDB;

CREATE TABLE prescription_items (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  prescription_id BIGINT UNSIGNED NOT NULL,
  drug_name VARCHAR(140) NOT NULL,
  dosage VARCHAR(80) NOT NULL,
  frequency VARCHAR(80) NOT NULL,
  duration VARCHAR(80) NOT NULL,
  quantity INT UNSIGNED NOT NULL DEFAULT 1,
  CONSTRAINT fk_rx_item FOREIGN KEY (prescription_id) REFERENCES prescriptions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE wards_beds (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  ward_name VARCHAR(80) NOT NULL,
  bed_code VARCHAR(24) NOT NULL UNIQUE,
  bed_type ENUM('GENERAL','ICU','CCU','PEDIATRIC') NOT NULL DEFAULT 'GENERAL',
  status ENUM('AVAILABLE','OCCUPIED','MAINTENANCE') NOT NULL DEFAULT 'AVAILABLE',
  patient_id BIGINT UNSIGNED NULL,
  admitted_at DATETIME NULL,
  CONSTRAINT fk_bed_patient FOREIGN KEY (patient_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE lab_orders (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  patient_id BIGINT UNSIGNED NOT NULL,
  ordered_by BIGINT UNSIGNED NOT NULL,
  test_name VARCHAR(140) NOT NULL,
  priority ENUM('NORMAL','URGENT') NOT NULL DEFAULT 'NORMAL',
  status ENUM('PENDING','PROCESSING','COMPLETED') NOT NULL DEFAULT 'PENDING',
  result_summary TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_lab_patient FOREIGN KEY (patient_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE invoices (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  invoice_no VARCHAR(32) NOT NULL UNIQUE,
  patient_id BIGINT UNSIGNED NOT NULL,
  appointment_id BIGINT UNSIGNED NULL,
  subtotal DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  tax DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  total DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  status ENUM('PENDING','PAID','OVERDUE') NOT NULL DEFAULT 'PENDING',
  paid_at DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_inv_patient FOREIGN KEY (patient_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE notifications (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id BIGINT UNSIGNED NOT NULL,
  category ENUM('APPOINTMENT','QUEUE','LAB','SYSTEM') NOT NULL DEFAULT 'SYSTEM',
  channel ENUM('EMAIL','IN_APP','SMS','PUSH') NOT NULL DEFAULT 'IN_APP',
  subject VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  delivery_status ENUM('PENDING','DELIVERED','FAILED') NOT NULL DEFAULT 'PENDING',
  is_read TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_notif_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE audit_logs (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_user_id BIGINT UNSIGNED NULL,
  action VARCHAR(80) NOT NULL,
  resource VARCHAR(80) NOT NULL,
  resource_id VARCHAR(64) NULL,
  severity ENUM('LOW','MEDIUM','HIGH','CRITICAL') NOT NULL DEFAULT 'LOW',
  ip_address VARCHAR(64) NULL,
  metadata_json JSON NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_severity (severity, created_at)
) ENGINE=InnoDB;

-- =============================================================================
-- 2. SEED ROLES (4 rows)
-- =============================================================================
INSERT INTO roles (id, code, name) VALUES
  (1, 'PATIENT', 'Patient'),
  (2, 'DOCTOR',  'Doctor'),
  (3, 'CLERK',   'Clerk'),
  (4, 'ADMIN',   'Administrator');

-- =============================================================================
-- 3. SEED DEPARTMENTS (20 rows)
-- =============================================================================
INSERT INTO departments (id, name, code, is_active) VALUES
  (1,  'General Outpatient',      'OPD', 1),
  (2,  'Cardiology',              'CRD', 1),
  (3,  'Orthopedics',             'ORT', 1),
  (4,  'Pediatrics',              'PED', 1),
  (5,  'Neurology',               'NEU', 1),
  (6,  'Dermatology',             'DRM', 1),
  (7,  'Gynecology & Obstetrics', 'GYN', 1),
  (8,  'Ophthalmology',           'OPH', 1),
  (9,  'ENT (Otolaryngology)',    'ENT', 1),
  (10, 'Psychiatry',              'PSY', 1),
  (11, 'Urology',                 'URO', 1),
  (12, 'Gastroenterology',        'GAS', 1),
  (13, 'Pulmonology',             'PUL', 1),
  (14, 'Endocrinology',           'END', 1),
  (15, 'Nephrology',              'NEP', 1),
  (16, 'Oncology',                'ONC', 1),
  (17, 'Dental & Maxillofacial',  'DNT', 1),
  (18, 'Emergency Medicine',      'EMG', 1),
  (19, 'Radiology & Imaging',     'RAD', 1),
  (20, 'Physiotherapy & Rehab',   'PHY', 1);

-- =============================================================================
-- 4. SEED USERS (44 rows)
-- =============================================================================
INSERT INTO users (id, role_id, department_id, full_name, email, phone, password_hash, is_active) VALUES
  (1,  4, NULL, 'System Admin',         'admin@shams.local',     '+8801700000001', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (2,  3, 1,    'Front Desk Clerk',     'clerk@shams.local',     '+8801700000002', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (5,  3, 2,    'Nadia Sultana',        'clerk2@shams.local',    '+8801700000005', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (6,  3, 18,   'Kamrul Islam',         'clerk3@shams.local',    '+8801700000006', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (3,  2, 1,    'Dr. Ayesha Rahman',    'doctor@shams.local',    '+8801700000003', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (7,  2, 2,    'Dr. Mahmudul Hasan',   'doctor2@shams.local',   '+8801700000007', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (8,  2, 3,    'Dr. Tanvir Ahmed',     'doctor3@shams.local',   '+8801700000008', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (9,  2, 4,    'Dr. Farhana Akter',    'doctor4@shams.local',   '+8801700000009', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (10, 2, 5,    'Dr. Rafiqul Karim',    'doctor5@shams.local',   '+8801700000010', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (11, 2, 6,    'Dr. Shirin Jahan',     'doctor6@shams.local',   '+8801700000011', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (12, 2, 7,    'Dr. Nusrat Chowdhury', 'doctor7@shams.local',   '+8801700000012', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (13, 2, 8,    'Dr. Imran Hossain',    'doctor8@shams.local',   '+8801700000013', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (14, 2, 9,    'Dr. Samira Kabir',     'doctor9@shams.local',   '+8801700000014', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (15, 2, 10,   'Dr. Zahidul Alam',     'doctor10@shams.local',  '+8801700000015', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (16, 2, 11,   'Dr. Ashraful Haque',   'doctor11@shams.local',  '+8801700000016', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (17, 2, 12,   'Dr. Meherun Nesa',     'doctor12@shams.local',  '+8801700000017', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (18, 2, 13,   'Dr. Sajjadur Rahman',  'doctor13@shams.local',  '+8801700000018', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (19, 2, 14,   'Dr. Tasnim Ferdous',   'doctor14@shams.local',  '+8801700000019', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (20, 2, 15,   'Dr. Mizanur Rahman',   'doctor15@shams.local',  '+8801700000020', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (21, 2, 16,   'Dr. Rubina Yasmin',    'doctor16@shams.local',  '+8801700000021', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (22, 2, 17,   'Dr. Arifur Zaman',     'doctor17@shams.local',  '+8801700000022', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (23, 2, 18,   'Dr. Shakil Mahmud',    'doctor18@shams.local',  '+8801700000023', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (24, 2, 19,   'Dr. Maliha Islam',     'doctor19@shams.local',  '+8801700000024', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (25, 2, 20,   'Dr. Faisal Siddiqui',  'doctor20@shams.local',  '+8801700000025', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (4,  1, NULL, 'Tariq Hasan',          'patient@shams.local',   '+8801700000004', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (26, 1, NULL, 'Anika Tabassum',       'patient2@shams.local',  '+8801711000002', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (27, 1, NULL, 'Rashedul Bari',        'patient3@shams.local',  '+8801711000003', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (28, 1, NULL, 'Sadia Afrin',          'patient4@shams.local',  '+8801711000004', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (29, 1, NULL, 'Naimur Rahman',        'patient5@shams.local',  '+8801711000005', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (30, 1, NULL, 'Tanjina Haque',        'patient6@shams.local',  '+8801711000006', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (31, 1, NULL, 'Mehedi Hasan',         'patient7@shams.local',  '+8801711000007', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (32, 1, NULL, 'Ruma Akter',           'patient8@shams.local',  '+8801711000008', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (33, 1, NULL, 'Habibul Bashar',       'patient9@shams.local',  '+8801711000009', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (34, 1, NULL, 'Sumaiya Khatun',       'patient10@shams.local', '+8801711000010', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (35, 1, NULL, 'Rakibul Islam',        'patient11@shams.local', '+8801711000011', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (36, 1, NULL, 'Jannatul Ferdous',     'patient12@shams.local', '+8801711000012', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (37, 1, NULL, 'Sohag Mia',            'patient13@shams.local', '+8801711000013', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (38, 1, NULL, 'Ishrat Jahan',         'patient14@shams.local', '+8801711000014', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (39, 1, NULL, 'Arif Hossain',         'patient15@shams.local', '+8801711000015', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (40, 1, NULL, 'Fariha Nasrin',        'patient16@shams.local', '+8801711000016', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (41, 1, NULL, 'Shuvo Das',            'patient17@shams.local', '+8801711000017', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (42, 1, NULL, 'Lamia Rahman',         'patient18@shams.local', '+8801711000018', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (43, 1, NULL, 'Kawsar Ahmed',         'patient19@shams.local', '+8801711000019', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1),
  (44, 1, NULL, 'Mim Chowdhury',        'patient20@shams.local', '+8801711000020', '$2a$12$aWtywtU6wFjXyIg6Zo558el.ZMjk6tvTF2PDbXyisMkaG8bOX0hgO', 1);

-- =============================================================================
-- 5. SEED PATIENT PROFILES (20 rows)
-- =============================================================================
INSERT INTO patient_profiles (user_id, mrn, date_of_birth, gender, blood_group, address, emergency_contact, insurance_provider, insurance_policy_no) VALUES
  (4,  'MRN-2026-0004', '1995-04-12', 'MALE',   'O+',  'House 14, Road 7, Dhanmondi, Dhaka',         '+8801712000004', 'Guardian Health', 'GH-1004'),
  (26, 'MRN-2026-0026', '1998-09-21', 'FEMALE', 'A+',  'Flat 4B, Banani Road 11, Dhaka',             '+8801712000026', 'MetLife Care',    'ML-1026'),
  (27, 'MRN-2026-0027', '1992-01-17', 'MALE',   'B+',  'House 22, Uttara Sector 7, Dhaka',           '+8801712000027', NULL,              NULL),
  (28, 'MRN-2026-0028', '2000-06-03', 'FEMALE', 'AB+', 'Road 5, Mirpur DOHS, Dhaka',                 '+8801712000028', 'Pragati Life',    'PL-1028'),
  (29, 'MRN-2026-0029', '1989-11-28', 'MALE',   'O-',  'House 9, Gulshan 1, Dhaka',                  '+8801712000029', 'Guardian Health', 'GH-1029'),
  (30, 'MRN-2026-0030', '1996-02-14', 'FEMALE', 'A-',  '48 Green Road, Panthapath, Dhaka',           '+8801712000030', NULL,              NULL),
  (31, 'MRN-2026-0031', '1993-07-09', 'MALE',   'B-',  'House 31, Mohammadpur, Dhaka',               '+8801712000031', 'Delta Care',      'DC-1031'),
  (32, 'MRN-2026-0032', '2001-12-19', 'FEMALE', 'O+',  '19 Bailey Road, Ramna, Dhaka',               '+8801712000032', NULL,              NULL),
  (33, 'MRN-2026-0033', '1987-05-25', 'MALE',   'A+',  'House 12, Lalmatia Block D, Dhaka',          '+8801712000033', 'MetLife Care',    'ML-1033'),
  (34, 'MRN-2026-0034', '1999-08-30', 'FEMALE', 'AB-', 'House 6, Baridhara J Block, Dhaka',          '+8801712000034', NULL,              NULL),
  (35, 'MRN-2026-0035', '1994-03-11', 'MALE',   'B+',  '84 Malibagh Chowdhury Para, Dhaka',          '+8801712000035', 'Guardian Health', 'GH-1035'),
  (36, 'MRN-2026-0036', '1997-10-05', 'FEMALE', 'O+',  'House 17, Niketon, Gulshan, Dhaka',          '+8801712000036', NULL,              NULL),
  (37, 'MRN-2026-0037', '1991-06-22', 'MALE',   'A+',  '27 Sutrapur Main Road, Old Dhaka',           '+8801712000037', 'Pragati Life',    'PL-1037'),
  (38, 'MRN-2026-0038', '2002-01-15', 'FEMALE', 'O-',  'House 3, Shantinagar, Dhaka',                '+8801712000038', NULL,              NULL),
  (39, 'MRN-2026-0039', '1988-09-04', 'MALE',   'B+',  'House 41, Bashundhara R/A, Dhaka',           '+8801712000039', 'Delta Care',      'DC-1039'),
  (40, 'MRN-2026-0040', '1995-12-08', 'FEMALE', 'A-',  '11 Eskaton Garden Road, Dhaka',              '+8801712000040', NULL,              NULL),
  (41, 'MRN-2026-0041', '1990-04-27', 'MALE',   'AB+', 'House 29, Khilgaon Taltola, Dhaka',          '+8801712000041', 'Guardian Health', 'GH-1041'),
  (42, 'MRN-2026-0042', '2003-07-18', 'FEMALE', 'O+',  'House 8, Farmgate, Tejgaon, Dhaka',          '+8801712000042', NULL,              NULL),
  (43, 'MRN-2026-0043', '1986-02-02', 'MALE',   'B-',  '63 Wari Street, Dhaka',                      '+8801712000043', 'MetLife Care',    'ML-1043'),
  (44, 'MRN-2026-0044', '1999-11-13', 'FEMALE', 'A+',  'House 15, Segunbagicha, Dhaka',              '+8801712000044', NULL,              NULL);

-- =============================================================================
-- 6. SEED DOCTOR PROFILES (20 rows)
-- =============================================================================
INSERT INTO doctor_profiles (user_id, specialty, qualifications, languages, bio, consultation_fee, rating, experience_years) VALUES
  (3,  'Internal Medicine',         'MBBS, FCPS',               'English, Bengali', 'Outpatient diagnostics and chronic care.',            25.00, 4.90, 9),
  (7,  'Interventional Cardiology', 'MBBS, MD (Cardiology)',    'English, Bengali', 'Chest pain evaluation, ECG, and heart failure care.', 45.00, 4.95, 14),
  (8,  'Orthopedic Surgery',        'MBBS, MS (Ortho)',         'English, Bengali', 'Sports injuries, fractures, and joint replacement.',  40.00, 4.82, 11),
  (9,  'General Pediatrics',        'MBBS, DCH, FCPS',          'English, Bengali', 'Childhood immunization, growth, and acute care.',     28.00, 4.91, 8),
  (10, 'Clinical Neurology',        'MBBS, MD (Neurology)',     'English, Bengali', 'Migraine, stroke follow-up, and epilepsy care.',      50.00, 4.88, 13),
  (11, 'Dermatology & Venerology',  'MBBS, DDV, FCPS',          'English, Bengali', 'Eczema, acne, and dermatological procedures.',        30.00, 4.75, 7),
  (12, 'Obstetrics & Gynecology',   'MBBS, FCPS (OBGYN)',       'English, Bengali', 'Prenatal care, women''s health, and gynecology.',     38.00, 4.93, 12),
  (13, 'Ophthalmology',             'MBBS, DO, FCPS',           'English, Bengali', 'Cataract screening, glaucoma, and vision care.',      32.00, 4.80, 10),
  (14, 'ENT Specialist',            'MBBS, DLO, MS',            'English, Bengali', 'Sinusitis, hearing assessment, and throat care.',     30.00, 4.77, 8),
  (15, 'Adult Psychiatry',          'MBBS, MPhil (Psychiatry)', 'English, Bengali', 'Anxiety, depression, and stress management.',         42.00, 4.86, 11),
  (16, 'Urology',                   'MBBS, MS (Urology)',       'English, Bengali', 'Kidney stones, prostate health, and urinary care.',   44.00, 4.79, 10),
  (17, 'Gastroenterology',          'MBBS, MD (Gastro)',        'English, Bengali', 'Endoscopy, liver disease, and digestive disorders.',  40.00, 4.84, 9),
  (18, 'Pulmonology',               'MBBS, MD (Chest)',         'English, Bengali', 'Asthma, COPD, and respiratory diagnostics.',          36.00, 4.81, 10),
  (19, 'Endocrinology',             'MBBS, DEM, FCPS',          'English, Bengali', 'Diabetes, thyroid, and hormonal disorders.',          38.00, 4.92, 12),
  (20, 'Nephrology',                'MBBS, MD (Nephrology)',    'English, Bengali', 'Chronic kidney disease and hypertension care.',       45.00, 4.85, 13),
  (21, 'Medical Oncology',          'MBBS, MD (Oncology)',      'English, Bengali', 'Cancer screening, chemotherapy, and supportive care.',55.00, 4.94, 15),
  (22, 'Dental Surgery',            'BDS, FCPS (OMS)',          'English, Bengali', 'Root canal, oral surgery, and preventive dentistry.', 22.00, 4.72, 6),
  (23, 'Emergency Medicine',        'MBBS, FCPS (Emergency)',   'English, Bengali', 'Acute trauma stabilization and triage.',              35.00, 4.89, 8),
  (24, 'Diagnostic Radiology',      'MBBS, MD (Radiology)',     'English, Bengali', 'Ultrasound, CT, and MRI reporting specialist.',       30.00, 4.76, 7),
  (25, 'Physical Rehabilitation',   'MBBS, FCPS (PM&R)',        'English, Bengali', 'Post-surgical rehab, back pain, and mobility.',       28.00, 4.83, 9);

-- =============================================================================
-- 7. SEED DOCTOR OPD SHIFTS (Morning & Afternoon windows for date-range filtering)
-- =============================================================================
INSERT IGNORE INTO doctor_shifts (doctor_id, day_of_week, start_time, end_time, slot_minutes, is_active)
SELECT u.id, d.dow, '09:00:00', '13:00:00', 15, 1
FROM users u
JOIN roles r ON r.id = u.role_id AND r.code = 'DOCTOR'
JOIN (
  SELECT 0 AS dow UNION ALL SELECT 1 UNION ALL SELECT 2 UNION ALL
  SELECT 3 UNION ALL SELECT 4 UNION ALL SELECT 6
) d
WHERE u.is_active = 1;

INSERT IGNORE INTO doctor_shifts (doctor_id, day_of_week, start_time, end_time, slot_minutes, is_active) VALUES
  (3,  1, '15:00:00', '18:00:00', 15, 1),
  (3,  3, '15:00:00', '18:00:00', 15, 1),
  (7,  2, '14:00:00', '17:00:00', 20, 1),
  (7,  4, '14:00:00', '17:00:00', 20, 1),
  (9,  0, '15:00:00', '18:00:00', 15, 1),
  (19, 1, '16:00:00', '19:00:00', 15, 1);

-- =============================================================================
-- 8. SEED WARDS & BEDS (20 rows, with occupied beds linked to sample patients)
-- =============================================================================
INSERT INTO wards_beds (ward_name, bed_code, bed_type, status, patient_id, admitted_at) VALUES
  ('General Ward 1', 'GW-101',  'GENERAL',   'AVAILABLE',   NULL, NULL),
  ('General Ward 1', 'GW-102',  'GENERAL',   'OCCUPIED',    27,   '2026-12-25 10:30:00'),
  ('General Ward 1', 'GW-103',  'GENERAL',   'AVAILABLE',   NULL, NULL),
  ('General Ward 1', 'GW-104',  'GENERAL',   'OCCUPIED',    29,   '2026-12-26 08:15:00'),
  ('General Ward 1', 'GW-105',  'GENERAL',   'AVAILABLE',   NULL, NULL),
  ('General Ward 2', 'GW-201',  'GENERAL',   'AVAILABLE',   NULL, NULL),
  ('General Ward 2', 'GW-202',  'GENERAL',   'OCCUPIED',    31,   '2026-12-24 14:00:00'),
  ('General Ward 2', 'GW-203',  'GENERAL',   'MAINTENANCE', NULL, NULL),
  ('General Ward 2', 'GW-204',  'GENERAL',   'AVAILABLE',   NULL, NULL),
  ('ICU',            'ICU-201', 'ICU',       'AVAILABLE',   NULL, NULL),
  ('ICU',            'ICU-202', 'ICU',       'OCCUPIED',    33,   '2026-12-23 21:45:00'),
  ('ICU',            'ICU-203', 'ICU',       'OCCUPIED',    35,   '2026-12-25 04:10:00'),
  ('ICU',            'ICU-204', 'ICU',       'AVAILABLE',   NULL, NULL),
  ('Pediatric Ward', 'PW-301',  'PEDIATRIC', 'MAINTENANCE', NULL, NULL),
  ('Pediatric Ward', 'PW-302',  'PEDIATRIC', 'AVAILABLE',   NULL, NULL),
  ('Pediatric Ward', 'PW-303',  'PEDIATRIC', 'OCCUPIED',    32,   '2026-12-26 11:20:00'),
  ('Pediatric Ward', 'PW-304',  'PEDIATRIC', 'AVAILABLE',   NULL, NULL),
  ('General Ward 1', 'GW-106',  'GENERAL',   'AVAILABLE',   NULL, NULL),
  ('ICU',            'ICU-205', 'ICU',       'OCCUPIED',    39,   '2026-12-22 17:00:00'),
  ('Pediatric Ward', 'PW-305',  'PEDIATRIC', 'AVAILABLE',   NULL, NULL);

-- =============================================================================
-- 9. SEED APPOINTMENTS (6 sample rows around Dec 27-30, 2026)
-- =============================================================================
INSERT INTO appointments (id, patient_id, doctor_id, department_id, shift_id, slot_start, visit_type, status, token_code, qr_payload, notes) VALUES
  (1, 4,  3,  1, 1, '2026-12-27 09:00:00', 'OPD',       'CHECKED_IN', 'OPD-001', 'SHAMS:APPT:1:OPD-001', 'Routine fever and BP review'),
  (2, 26, 7,  2, 8, '2026-12-27 09:30:00', 'OPD',       'SCHEDULED',  'CRD-002', 'SHAMS:APPT:2:CRD-002', 'ECG follow-up'),
  (3, 27, 8,  3, 15,'2026-12-28 10:00:00', 'FOLLOW_UP', 'SCHEDULED',  'ORT-003', 'SHAMS:APPT:3:ORT-003', 'Knee X-ray review'),
  (4, 28, 9,  4, 22,'2026-12-28 11:00:00', 'OPD',       'SCHEDULED',  'PED-004', 'SHAMS:APPT:4:PED-004', 'Vaccination consult'),
  (5, 29, 19, 14,92,'2026-12-29 09:15:00', 'OPD',       'COMPLETED',  'END-005', 'SHAMS:APPT:5:END-005', 'HbA1c check'),
  (6, 30, 3,  1, 1, '2026-12-26 10:00:00', 'WALK_IN',   'CANCELLED',  'OPD-006', 'SHAMS:APPT:6:OPD-006', 'Patient rescheduled');

-- =============================================================================
-- 10. SEED QUEUE ENTRIES, EMR, PRESCRIPTIONS, LAB ORDERS, NOTIFICATIONS & AUDIT
-- =============================================================================
INSERT INTO queue_entries (appointment_id, department_id, doctor_id, token_code, priority, state, called_at) VALUES
  (1, 1, 3, 'OPD-001', 'NORMAL', 'IN_CONSULTATION', '2026-12-27 09:02:00'),
  (2, 2, 7, 'CRD-002', 'URGENT', 'WAITING',         NULL);

INSERT INTO medical_records (id, patient_id, doctor_id, appointment_id, diagnosis, vitals_json, consultation_notes) VALUES
  (1, 29, 19, 5, 'Type 2 Diabetes Mellitus (Controlled)', JSON_OBJECT('bp', '128/82', 'hr', 76, 'temp_c', 36.7, 'spo2', 99), 'Continue metformin; repeat HbA1c in 3 months.');

INSERT INTO prescriptions (id, medical_record_id, patient_id, doctor_id, instructions, status) VALUES
  (1, 1, 29, 19, 'Take after meals with water.', 'PENDING');

INSERT INTO prescription_items (prescription_id, drug_name, dosage, frequency, duration, quantity) VALUES
  (1, 'Metformin XR', '500mg', 'Twice daily', '30 days', 60);

INSERT INTO lab_orders (patient_id, ordered_by, test_name, priority, status, result_summary) VALUES
  (29, 19, 'HbA1c & Fasting Glucose', 'NORMAL', 'COMPLETED', 'HbA1c 6.4%'),
  (26, 7,  '12-Lead ECG & Lipid Panel', 'URGENT', 'PROCESSING', NULL),
  (4,  3,  'CBC with ESR', 'NORMAL', 'PENDING', NULL);

-- =============================================================================
-- 11. SEED INVOICES (20 rows)
-- =============================================================================
INSERT INTO invoices (invoice_no, patient_id, appointment_id, subtotal, tax, total, status, paid_at) VALUES
  ('INV-2026-0001', 4,  1,    25.00, 0.00, 25.00, 'PENDING', NULL),
  ('INV-2026-0002', 26, 2,    45.00, 2.25, 47.25, 'PAID',    '2026-12-27 08:40:00'),
  ('INV-2026-0003', 27, 3,    40.00, 2.00, 42.00, 'PAID',    '2026-12-26 16:10:00'),
  ('INV-2026-0004', 28, 4,    28.00, 0.00, 28.00, 'PENDING', NULL),
  ('INV-2026-0005', 29, 5,    50.00, 2.50, 52.50, 'PAID',    '2026-12-26 11:05:00'),
  ('INV-2026-0006', 30, NULL, 30.00, 1.50, 31.50, 'PENDING', NULL),
  ('INV-2026-0007', 31, NULL, 38.00, 1.90, 39.90, 'PAID',    '2026-12-24 14:30:00'),
  ('INV-2026-0008', 32, NULL, 32.00, 0.00, 32.00, 'PENDING', NULL),
  ('INV-2026-0009', 33, NULL, 30.00, 1.50, 31.50, 'PAID',    '2026-12-23 22:00:00'),
  ('INV-2026-0010', 34, NULL, 42.00, 2.10, 44.10, 'PAID',    '2026-12-22 10:15:00'),
  ('INV-2026-0011', 35, NULL, 44.00, 2.20, 46.20, 'PENDING', NULL),
  ('INV-2026-0012', 36, NULL, 40.00, 2.00, 42.00, 'PAID',    '2026-12-21 15:45:00'),
  ('INV-2026-0013', 37, NULL, 36.00, 0.00, 36.00, 'PENDING', NULL),
  ('INV-2026-0014', 38, NULL, 38.00, 1.90, 39.90, 'PAID',    '2026-12-20 09:50:00'),
  ('INV-2026-0015', 39, NULL, 45.00, 2.25, 47.25, 'PENDING', NULL),
  ('INV-2026-0016', 40, NULL, 55.00, 2.75, 57.75, 'PAID',    '2026-12-19 13:20:00'),
  ('INV-2026-0017', 41, NULL, 22.00, 0.00, 22.00, 'PAID',    '2026-12-18 11:10:00'),
  ('INV-2026-0018', 42, NULL, 35.00, 1.75, 36.75, 'PENDING', NULL),
  ('INV-2026-0019', 43, NULL, 30.00, 1.50, 31.50, 'PAID',    '2026-12-17 17:05:00'),
  ('INV-2026-0020', 44, NULL, 28.00, 0.00, 28.00, 'PENDING', NULL);

INSERT INTO notifications (user_id, category, channel, subject, body, delivery_status, is_read) VALUES
  (4,  'APPOINTMENT', 'IN_APP', 'Appointment Confirmed', 'Token OPD-001 is scheduled for 2026-12-27 09:00:00.', 'DELIVERED', 0),
  (26, 'LAB',         'EMAIL',  'ECG & Lipid Panel',     'Your cardiology lab order is currently being processed.', 'DELIVERED', 0),
  (29, 'QUEUE',       'SMS',    'Prescription Ready',    'Your Metformin XR prescription is pending pharmacy pickup.', 'DELIVERED', 1);

INSERT INTO audit_logs (actor_user_id, action, resource, resource_id, severity, ip_address, metadata_json) VALUES
  (1, 1, 'DATABASE_SEED', 'shams_db', 'LOW', '127.0.0.1', JSON_OBJECT('version', '2026.12', 'seeded', true)),
  (2, 2, 'CHECK_IN',      'APPT-1',   'LOW', '127.0.0.1', JSON_OBJECT('token', 'OPD-001'));
