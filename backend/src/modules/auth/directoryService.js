const bcrypt = require('bcryptjs');

/**
 * Handles patient registration, department/doctor discovery, and user RBAC management.
 */
class DirectoryService {
  /**
   * @param {import('mysql2/promise').Pool} dbPool MySQL connection pool.
   */
  constructor(dbPool) {
    this.dbPool = dbPool;
  }

  /**
   * Registers a new PATIENT account and creates an initial patient profile row.
   *
   * @param {Object} input Registration payload.
   * @param {string} input.fullName Patient full name.
   * @param {string} input.email Email address.
   * @param {string} input.password Plaintext password.
   * @param {string} [input.phone] Contact phone number.
   * @returns {Promise<{ userId: number, mrn: string }>} Created patient identifiers.
   */
  async registerPatient({ fullName, email, password, phone = null }) {
    const normalizedEmail = email.trim().toLowerCase();
    const conn = await this.dbPool.getConnection();

    try {
      await conn.beginTransaction();

      const [existing] = await conn.execute(
        'SELECT id FROM users WHERE email = ? LIMIT 1',
        [normalizedEmail]
      );
      if (existing.length > 0) {
        throw Object.assign(new Error('An account with this email already exists.'), {
          statusCode: 409,
        });
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const [userRes] = await conn.execute(
        `INSERT INTO users (role_id, department_id, full_name, email, phone, password_hash, is_active)
         VALUES (1, NULL, ?, ?, ?, ?, 1)`,
        [fullName.trim(), normalizedEmail, phone, passwordHash]
      );

      const userId = userRes.insertId;
      const mrn = `MRN-${String(userId).padStart(6, '0')}`;
      await conn.execute(
        'INSERT INTO patient_profiles (user_id, mrn) VALUES (?, ?)',
        [userId, mrn]
      );

      await conn.commit();
      return { userId, mrn };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Lists active departments and doctor profiles for booking and OPD routing.
   *
   * @param {Object} [filters] Optional search filters.
   * @param {string} [filters.search] Name or specialty substring.
   * @param {number} [filters.departmentId] Department filter ID.
   * @returns {Promise<{ departments: Array<Object>, doctors: Array<Object> }>} Directory data.
   */
  async listDepartmentsAndDoctors({ search = '', departmentId = null } = {}) {
    const [departments] = await this.dbPool.execute(
      `SELECT id, name, code, is_active FROM departments WHERE is_active = 1 ORDER BY name ASC`
    );

    const params = [];
    let sql = `
      SELECT u.id, u.full_name, u.department_id, d.name AS department_name,
             dp.specialty, dp.qualifications, dp.languages, dp.bio,
             dp.consultation_fee, dp.rating, dp.experience_years
      FROM users u
      JOIN roles r ON r.id = u.role_id AND r.code = 'DOCTOR'
      LEFT JOIN departments d ON d.id = u.department_id
      LEFT JOIN doctor_profiles dp ON dp.user_id = u.id
      WHERE u.is_active = 1
    `;

    if (departmentId) {
      sql += ' AND u.department_id = ?';
      params.push(Number(departmentId));
    }
    if (search.trim()) {
      sql += ' AND (u.full_name LIKE ? OR dp.specialty LIKE ? OR d.name LIKE ?)';
      const like = `%${search.trim()}%`;
      params.push(like, like, like);
    }

    sql += ' ORDER BY u.full_name ASC';
    const [doctors] = await this.dbPool.execute(sql, params);

    return { departments, doctors };
  }

  /**
   * Lists users with roles for the Admin RBAC screen.
   *
   * @returns {Promise<Array<Object>>} User directory rows.
   */
  async listUsers() {
    const [rows] = await this.dbPool.execute(
      `SELECT u.id, u.full_name, u.email, u.phone, u.is_active, u.last_login_at,
              r.code AS role, d.name AS department_name
       FROM users u
       JOIN roles r ON r.id = u.role_id
       LEFT JOIN departments d ON d.id = u.department_id
       ORDER BY u.id ASC`
    );
    return rows;
  }

  /**
   * Activates or deactivates a user account and logs an audit entry.
   *
   * @param {number} targetUserId Target user ID.
   * @param {boolean} isActive Desired active flag.
   * @param {number} actorUserId Admin performing the change.
   * @returns {Promise<{ userId: number, isActive: boolean }>} Updated state.
   */
  async setUserActive(targetUserId, isActive, actorUserId) {
    const flag = isActive ? 1 : 0;
    const [res] = await this.dbPool.execute(
      'UPDATE users SET is_active = ? WHERE id = ?',
      [flag, targetUserId]
    );
    if (res.affectedRows === 0) {
      throw Object.assign(new Error('User not found.'), { statusCode: 404 });
    }

    await this.dbPool.execute(
      `INSERT INTO audit_logs (actor_user_id, action, resource, resource_id, severity)
       VALUES (?, ?, 'users', ?, 'MEDIUM')`,
      [actorUserId, flag ? 'USER_ACTIVATED' : 'USER_DEACTIVATED', String(targetUserId)]
    );

    return { userId: targetUserId, isActive: Boolean(flag) };
  }
}

module.exports = { DirectoryService };
