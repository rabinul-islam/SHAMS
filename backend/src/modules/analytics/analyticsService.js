/**
 * Aggregates MySQL operational datasets formatted for Chart.js dashboards.
 */
class AnalyticsService {
  /**
   * @param {import('mysql2/promise').Pool} dbPool MySQL connection pool.
   */
  constructor(dbPool) {
    this.dbPool = dbPool;
  }

  /**
   * Returns KPI cards and Chart.js-ready series for admin analytics.
   *
   * @returns {Promise<Object>} KPIs and chart datasets.
   */
  async getAdminDashboardSeries() {
    const [apptStatus] = await this.dbPool.execute(
      `SELECT status, COUNT(*) AS total FROM appointments GROUP BY status`
    );
    const [bedStatus] = await this.dbPool.execute(
      `SELECT status, COUNT(*) AS total FROM wards_beds GROUP BY status`
    );
    const [deptLoad] = await this.dbPool.execute(
      `SELECT d.name, COUNT(a.id) AS total
       FROM departments d
       LEFT JOIN appointments a ON a.department_id = d.id
       GROUP BY d.id, d.name
       ORDER BY d.name ASC`
    );

    return {
      appointmentBreakdown: {
        labels: apptStatus.map((r) => r.status),
        values: apptStatus.map((r) => Number(r.total)),
      },
      bedBreakdown: {
        labels: bedStatus.map((r) => r.status),
        values: bedStatus.map((r) => Number(r.total)),
      },
      departmentLoad: {
        labels: deptLoad.map((r) => r.name),
        values: deptLoad.map((r) => Number(r.total)),
      },
    };
  }
}

module.exports = { AnalyticsService };
