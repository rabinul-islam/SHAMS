/**
 * Manages electronic medical records and linked digital prescriptions.
 */
class EmrService {
  /**
   * @param {import('mysql2/promise').Pool} dbPool MySQL connection pool.
   */
  constructor(dbPool) {
    this.dbPool = dbPool;
  }

  /**
   * Creates a medical record and optional prescription items inside one transaction.
   *
   * @param {Object} input Clinical encounter payload.
   * @param {number} input.patientId Patient user ID.
   * @param {number} input.doctorId Doctor user ID.
   * @param {number|null} [input.appointmentId] Linked appointment ID.
   * @param {string} input.diagnosis Primary diagnosis.
   * @param {Object} [input.vitals] Vital signs map (BP, HR, Temp, SpO2).
   * @param {string} [input.consultationNotes] Free-text clinical notes.
   * @param {Array<Object>} [input.medications] Prescription medication rows.
   * @param {string} [input.instructions] Patient dispensing/usage instructions.
   * @returns {Promise<{ recordId: number, prescriptionId: number|null }>} Created IDs.
   */
  async createEncounterRecord(input) {
    const {
      patientId,
      doctorId,
      appointmentId = null,
      diagnosis,
      vitals = {},
      consultationNotes = '',
      medications = [],
      instructions = '',
    } = input;

    const conn = await this.dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [recRes] = await conn.execute(
        `INSERT INTO medical_records
          (patient_id, doctor_id, appointment_id, diagnosis, vitals_json, consultation_notes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [patientId, doctorId, appointmentId, diagnosis, JSON.stringify(vitals), consultationNotes]
      );
      const recordId = recRes.insertId;

      let prescriptionId = null;
      if (medications.length > 0) {
        const [rxRes] = await conn.execute(
          `INSERT INTO prescriptions (medical_record_id, patient_id, doctor_id, instructions, status)
           VALUES (?, ?, ?, ?, 'PENDING')`,
          [recordId, patientId, doctorId, instructions]
        );
        prescriptionId = rxRes.insertId;

        for (const med of medications) {
          await conn.execute(
            `INSERT INTO prescription_items
              (prescription_id, drug_name, dosage, frequency, duration, quantity)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
              prescriptionId,
              med.drugName,
              med.dosage,
              med.frequency,
              med.duration,
              Number(med.quantity || 1),
            ]
          );
        }
      }

      await conn.commit();
      return { recordId, prescriptionId };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
}

module.exports = { EmrService };
