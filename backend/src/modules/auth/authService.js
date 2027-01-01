const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

/**
 * Handles credential verification, registration, and audit-logged authentication.
 */
class AuthService {
  /**
   * @param {import('mysql2/promise').Pool} dbPool MySQL connection pool.
   */
  constructor(dbPool) {
    this.dbPool = dbPool;
  }

  /**
   * Authenticates a user by email/password and records a login audit event.
   *
   * @param {Object} params Login payload.
   * @param {string} params.email User email address.
   * @param {string} params.password Plaintext password.
   * @param {string} [params.ipAddress] Client IP for audit trail.
   * @returns {Promise<{ token: string, user: Object }>} JWT and sanitized profile.
   */
  async login({ email, password, ipAddress = '0.0.0.0' }) {
    const [rows] = await this.dbPool.execute(
      `SELECT u.id, u.full_name, u.email, u.password_hash, u.is_active, u.department_id, r.code AS role
       FROM users u
       JOIN roles r ON r.id = u.role_id
       WHERE u.email = ? LIMIT 1`,
      [email.trim().toLowerCase()]
    );

    const user = rows[0];
    if (!user || !user.is_active) {
      throw Object.assign(new Error('Invalid credentials or inactive account.'), { statusCode: 401 });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw Object.assign(new Error('Invalid credentials or inactive account.'), { statusCode: 401 });
    }

    await this.dbPool.execute('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);
    await this.dbPool.execute(
      `INSERT INTO audit_logs (actor_user_id, action, resource, resource_id, severity, ip_address)
       VALUES (?, 'AUTH_LOGIN', 'users', ?, 'LOW', ?)`,
      [user.id, String(user.id), ipAddress]
    );

    const payload = { sub: user.id, role: user.role, departmentId: user.department_id };
    const token = jwt.sign(payload, process.env.JWT_SECRET || 'dev-secret-change-me', { expiresIn: '12h' });

    return {
      token,
      user: {
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        role: user.role,
        departmentId: user.department_id,
      },
    };
  }
}

module.exports = { AuthService };
