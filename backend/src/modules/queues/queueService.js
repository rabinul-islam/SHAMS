const ALLOWED_TRANSITIONS = {
  WAITING: ['CALLED', 'SKIPPED'],
  CALLED: ['IN_CONSULTATION', 'SKIPPED', 'WAITING'],
  IN_CONSULTATION: ['DONE'],
  SKIPPED: ['WAITING'],
  DONE: [],
};

/**
 * Enforces valid clinical queue state transitions and syncs appointment status.
 */
class QueueService {
  /**
   * @param {import('mysql2/promise').Pool} dbPool MySQL connection pool.
   */
  constructor(dbPool) {
    this.dbPool = dbPool;
  }

  /**
   * Transitions a queue entry to a new state inside a transaction.
   *
   * @param {number} queueEntryId Target row ID in `queue_entries`.
   * @param {'WAITING'|'CALLED'|'IN_CONSULTATION'|'SKIPPED'|'DONE'} nextState Desired state.
   * @returns {Promise<Object>} Updated queue transition payload.
   */
  async transitionState(queueEntryId, nextState) {
    const conn = await this.dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [rows] = await conn.execute(
        `SELECT id, appointment_id, state FROM queue_entries WHERE id = ? FOR UPDATE`,
        [queueEntryId]
      );
      const entry = rows[0];
      if (!entry) {
        throw Object.assign(new Error('Queue entry not found.'), { statusCode: 404 });
      }

      const allowed = ALLOWED_TRANSITIONS[entry.state] || [];
      if (!allowed.includes(nextState)) {
        throw Object.assign(
          new Error(`Invalid queue transition: ${entry.state} -> ${nextState}`),
          { statusCode: 409 }
        );
      }

      await conn.execute(
        `UPDATE queue_entries
         SET state = ?,
             called_at = IF(? = 'CALLED', NOW(), called_at),
             completed_at = IF(? = 'DONE', NOW(), completed_at)
         WHERE id = ?`,
        [nextState, nextState, nextState, queueEntryId]
      );

      if (nextState === 'IN_CONSULTATION') {
        await conn.execute(
          `UPDATE appointments SET status = 'IN_CONSULTATION' WHERE id = ?`,
          [entry.appointment_id]
        );
      } else if (nextState === 'DONE') {
        await conn.execute(
          `UPDATE appointments SET status = 'COMPLETED' WHERE id = ?`,
          [entry.appointment_id]
        );
      }

      await conn.commit();
      return { queueEntryId, previousState: entry.state, currentState: nextState };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
}

module.exports = { QueueService, ALLOWED_TRANSITIONS };
