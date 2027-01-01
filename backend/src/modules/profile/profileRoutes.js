const express = require('express');
const bcrypt = require('bcryptjs');

function createProfileRoutes(dbPool, authenticateJwt) {
  const router = express.Router();

  router.get('/profile/me', authenticateJwt, async (req, res, next) => {
    try {
      const userId = req.user.sub ?? req.user.id;
      const role = req.user.role;

      const [[user]] = await dbPool.execute(
        `SELECT u.id,
                u.full_name,
                u.email,
                u.phone,
                u.department_id,
                u.is_active,
                r.code AS role,
                d.name AS department_name
         FROM users u
         JOIN roles r ON r.id = u.role_id
         LEFT JOIN departments d ON d.id = u.department_id
         WHERE u.id = ?
         LIMIT 1`,
        [userId]
      );

      if (!user) {
        return res.status(404).json({ message: 'User not found.' });
      }

      let extra = {};
      let stats = {};

      if (role === 'PATIENT') {
        const [[pp]] = await dbPool.execute(
          `SELECT mrn,
                  DATE_FORMAT(date_of_birth, '%Y-%m-%d') AS date_of_birth,
                  gender,
                  blood_group,
                  address,
                  emergency_contact
           FROM patient_profiles
           WHERE user_id = ?
           LIMIT 1`,
          [userId]
        );
        extra = pp || {};

        const [[appt]] = await dbPool.execute(
          `SELECT COUNT(*) AS cnt FROM appointments
           WHERE patient_id = ? AND status IN ('SCHEDULED','CHECKED_IN','IN_CONSULTATION')`,
          [userId]
        );
        const [[rx]] = await dbPool.execute(
          `SELECT COUNT(*) AS cnt FROM prescriptions WHERE patient_id = ? AND status = 'PENDING'`,
          [userId]
        );
        const [[emr]] = await dbPool.execute(
          `SELECT COUNT(*) AS cnt FROM medical_records WHERE patient_id = ?`,
          [userId]
        );
        stats = {
          upcoming_appointments: Number(appt?.cnt ?? 0),
          active_prescriptions: Number(rx?.cnt ?? 0),
          emr_records: Number(emr?.cnt ?? 0),
        };
      } else if (role === 'DOCTOR') {
        const [[dp]] = await dbPool.execute(
          `SELECT specialty, qualifications, languages, bio, consultation_fee, rating, experience_years
           FROM doctor_profiles
           WHERE user_id = ?
           LIMIT 1`,
          [userId]
        );
        extra = dp || {};

        const [[q]] = await dbPool.execute(
          `SELECT COUNT(*) AS cnt FROM queue_entries
           WHERE doctor_id = ? AND state IN ('WAITING','CALLED','IN_CONSULTATION')`,
          [userId]
        );
        const [[emr]] = await dbPool.execute(
          `SELECT COUNT(*) AS cnt FROM medical_records WHERE doctor_id = ?`,
          [userId]
        );
        const [[rx]] = await dbPool.execute(
          `SELECT COUNT(*) AS cnt FROM prescriptions WHERE doctor_id = ?`,
          [userId]
        );
        stats = {
          queue_count: Number(q?.cnt ?? 0),
          consultations_count: Number(emr?.cnt ?? 0),
          prescriptions_count: Number(rx?.cnt ?? 0),
        };
      } else if (role === 'CLERK') {
        const [[q]] = await dbPool.execute(
          `SELECT COUNT(*) AS cnt FROM queue_entries WHERE state IN ('WAITING','CALLED')`
        );
        const [[inv]] = await dbPool.execute(
          `SELECT COUNT(*) AS cnt FROM invoices WHERE status = 'PENDING'`
        );
        const [[beds]] = await dbPool.execute(
          `SELECT COUNT(*) AS cnt FROM wards_beds WHERE status = 'AVAILABLE'`
        );
        stats = {
          active_queue: Number(q?.cnt ?? 0),
          pending_invoices: Number(inv?.cnt ?? 0),
          available_beds: Number(beds?.cnt ?? 0),
        };
      }

      res.json({
        id: user.id,
        role: user.role,
        full_name: user.full_name,
        email: user.email,
        phone: user.phone,
        department_id: user.department_id,
        department_name: user.department_name,
        account_status: user.is_active ? 'ACTIVE' : 'INACTIVE',
        ...extra,
        stats,
      });
    } catch (err) {
      next(err);
    }
  });

  router.patch('/profile/me', authenticateJwt, async (req, res, next) => {
    const conn = await dbPool.getConnection();
    try {
      const userId = req.user.sub ?? req.user.id;
      const role = req.user.role;
      const {
        full_name,
        phone,
        blood_group,
        date_of_birth,
        address,
        emergency_contact,
        specialty,
        qualifications,
        languages,
        bio,
        consultation_fee,
      } = req.body || {};

      await conn.beginTransaction();

      await conn.execute(
        `UPDATE users
         SET full_name = COALESCE(?, full_name),
             phone = ?
         WHERE id = ?`,
        [full_name ? String(full_name).trim() : null, phone ?? null, userId]
      );

      if (role === 'PATIENT') {
        const mrn = `MRN-2026-${String(userId).padStart(4, '0')}`;
        await conn.execute(
          `INSERT INTO patient_profiles (user_id, mrn, blood_group, date_of_birth, address, emergency_contact)
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             blood_group = VALUES(blood_group),
             date_of_birth = VALUES(date_of_birth),
             address = VALUES(address),
             emergency_contact = VALUES(emergency_contact)`,
          [
            userId,
            mrn,
            blood_group || null,
            date_of_birth || null,
            address || null,
            emergency_contact || null,
          ]
        );
      } else if (role === 'DOCTOR') {
        await conn.execute(
          `INSERT INTO doctor_profiles (user_id, specialty, qualifications, languages, bio, consultation_fee)
           VALUES (?, ?, ?, ?, ?, ?)
           ON DUPLICATE KEY UPDATE
             specialty = COALESCE(VALUES(specialty), specialty),
             qualifications = VALUES(qualifications),
             languages = VALUES(languages),
             bio = VALUES(bio),
             consultation_fee = COALESCE(VALUES(consultation_fee), consultation_fee)`,
          [
            userId,
            specialty || 'General Outpatient',
            qualifications || null,
            languages || null,
            bio || null,
            consultation_fee !== undefined && consultation_fee !== ''
              ? Number(consultation_fee)
              : 25.0,
          ]
        );
      }

      await conn.commit();
      res.json({ ok: true, message: 'Profile updated.' });
    } catch (err) {
      await conn.rollback();
      next(err);
    } finally {
      conn.release();
    }
  });

  router.post('/auth/change-password', authenticateJwt, async (req, res, next) => {
    try {
      const userId = req.user.sub ?? req.user.id;
      const { currentPassword, newPassword } = req.body || {};

      if (!currentPassword || !newPassword) {
        return res.status(400).json({ message: 'Current and new passwords are required.' });
      }
      if (String(newPassword).length < 4) {
        return res.status(400).json({ message: 'New password must be at least 4 characters.' });
      }

      const [[user]] = await dbPool.execute(
        'SELECT id, password_hash FROM users WHERE id = ? LIMIT 1',
        [userId]
      );
      if (!user) {
        return res.status(404).json({ message: 'User not found.' });
      }

      const valid = await bcrypt.compare(String(currentPassword), user.password_hash);
      if (!valid) {
        return res.status(401).json({ message: 'Current password is incorrect.' });
      }

      const nextHash = await bcrypt.hash(String(newPassword), 10);
      await dbPool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [nextHash, userId]);

      res.json({ ok: true, message: 'Password changed successfully.' });
    } catch (err) {
      next(err);
    }
  });

  router.get('/directory/available', authenticateJwt, async (req, res, next) => {
  try {
    const slotStart = String(req.query.slotStart || '').trim();
    const search = `%${String(req.query.search || '').trim()}%`;
    if (!slotStart) return res.status(400).json({ message: 'slotStart is required.' });

    const [rows] = await dbPool.execute(
      `SELECT u.id, u.full_name, u.department_id, d.name AS department_name,
              dp.specialty, dp.consultation_fee, dp.rating
       FROM users u
       JOIN roles r ON r.id = u.role_id AND r.code = 'DOCTOR'
       LEFT JOIN departments d ON d.id = u.department_id
       LEFT JOIN doctor_profiles dp ON dp.user_id = u.id
       WHERE u.is_active = 1
         AND (u.full_name LIKE ? OR dp.specialty LIKE ? OR d.name LIKE ?)
         AND (
           NOT EXISTS (SELECT 1 FROM doctor_shifts ds WHERE ds.doctor_id = u.id AND ds.is_active = 1)
           OR EXISTS (
             SELECT 1 FROM doctor_shifts ds
             WHERE ds.doctor_id = u.id
               AND ds.is_active = 1
               AND ds.day_of_week = DAYOFWEEK(?) - 1
               AND TIME(?) >= ds.start_time
               AND TIME(?) < ds.end_time
           )
         )
         AND NOT EXISTS (
           SELECT 1 FROM appointments a
           WHERE a.doctor_id = u.id
             AND a.slot_start = ?
             AND a.status IN ('SCHEDULED','CHECKED_IN','IN_CONSULTATION')
         )`,
      [search, search, search, slotStart, slotStart, slotStart, slotStart]
    );
    res.json({ doctors: rows });
  } catch (err) {
    next(err);
  }
});

  router.get('/doctors/me/shifts', authenticateJwt, async (req, res, next) => {
    try {
      const userId = req.user.sub ?? req.user.id;
      const [rows] = await dbPool.execute(
        `SELECT id, day_of_week, start_time, end_time, slot_minutes, is_active
        FROM doctor_shifts WHERE doctor_id = ? ORDER BY day_of_week, start_time`,
        [userId]
      );
      res.json({ shifts: rows });
    } catch (err) {
      next(err);
    }
  });

  router.post('/doctors/me/shifts', authenticateJwt, async (req, res, next) => {
      try {
        const userId = req.user.sub ?? req.user.id;
        const { day_of_week, start_time, end_time, slot_minutes = 15 } = req.body || {};
        const dow = Number(day_of_week);
        const mins = Math.max(5, Number(slot_minutes) || 15);

        if (!Number.isInteger(dow) || dow < 0 || dow > 6) {
          return res.status(400).json({ message: 'day_of_week must be 0 (Sun) to 6 (Sat).' });
        }
        if (!start_time || !end_time || String(start_time) >= String(end_time)) {
          return res.status(400).json({ message: 'end_time must be later than start_time.' });
        }

        const [result] = await dbPool.execute(
          `INSERT INTO doctor_shifts (doctor_id, day_of_week, start_time, end_time, slot_minutes, is_active)
          VALUES (?, ?, ?, ?, ?, 1)
          ON DUPLICATE KEY UPDATE
            slot_minutes = VALUES(slot_minutes),
            is_active = 1`,
          [userId, dow, String(start_time), String(end_time), mins]
        );
        res.status(201).json({ id: result.insertId, ok: true });
      } catch (err) {
        next(err);
      }
    });

  // Helper: expand active doctor_shifts into concrete slot timestamps inside [fromDate, toDate]
  function buildSlotsForRange(shifts, fromDate, toDate) {
    const slots = [];
    const start = new Date(`${fromDate}T00:00:00`);
    const end = new Date(`${toDate}T23:59:59`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
      return slots;
    }

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dow = d.getDay(); // 0=Sun..6=Sat
      const ymd = d.toISOString().slice(0, 10);
      const dayShifts = shifts.filter((s) => Number(s.day_of_week) === dow && s.is_active);

      for (const s of dayShifts) {
        const [sh, sm] = String(s.start_time).split(':').map(Number);
        const [eh, em] = String(s.end_time).split(':').map(Number);
        const step = Math.max(5, Number(s.slot_minutes) || 15);

        let curMin = sh * 60 + (sm || 0);
        const endMin = eh * 60 + (em || 0);

        while (curMin + step <= endMin) {
          const hh = String(Math.floor(curMin / 60)).padStart(2, '0');
          const mm = String(curMin % 60).padStart(2, '0');
          slots.push(`${ymd} ${hh}:${mm}:00`);
          curMin += step;
        }
      }
    }
    return slots;
  }

  router.delete('/doctors/me/shifts/:shiftId', authenticateJwt, async (req, res, next) => {
    try {
      const userId = req.user.sub ?? req.user.id;
      const shiftId = Number(req.params.shiftId);
      if (!Number.isInteger(shiftId) || shiftId <= 0) {
        return res.status(400).json({ message: 'Invalid shiftId.' });
      }
      await dbPool.execute(
        'DELETE FROM doctor_shifts WHERE id = ? AND doctor_id = ?',
        [shiftId, userId]
      );
      res.json({ ok: true });
    } catch (err) {
      next(err);
    }
  });

  router.get('/directory/available-range', authenticateJwt, async (req, res, next) => {
    try {
      const fromDate = String(req.query.fromDate || '').trim();
      const toDate = String(req.query.toDate || '').trim();
      const searchLike = `%${String(req.query.search || '').trim()}%`;
      const deptId = req.query.departmentId ? Number(req.query.departmentId) : null;

      if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        return res.status(400).json({ message: 'fromDate and toDate (YYYY-MM-DD) are required.' });
      }

      const params = [searchLike, searchLike, searchLike];
      let deptSql = '';
      if (deptId) {
        deptSql = ' AND u.department_id = ?';
        params.push(deptId);
      }

      const [doctors] = await dbPool.execute(
        `SELECT u.id, u.full_name, u.department_id, d.name AS department_name,
                dp.specialty, dp.qualifications, dp.languages, dp.experience_years,
                dp.consultation_fee, dp.rating
         FROM users u
         JOIN roles r ON r.id = u.role_id AND r.code = 'DOCTOR'
         LEFT JOIN departments d ON d.id = u.department_id
         LEFT JOIN doctor_profiles dp ON dp.user_id = u.id
         WHERE u.is_active = 1
           AND (u.full_name LIKE ? OR dp.specialty LIKE ? OR d.name LIKE ?)
           ${deptSql}`,
        params
      );

      if (doctors.length === 0) {
        return res.json({ doctors: [] });
      }

      const docIds = doctors.map((d) => d.id);
      const placeholders = docIds.map(() => '?').join(',');

      const [shifts] = await dbPool.execute(
        `SELECT doctor_id, day_of_week, start_time, end_time, slot_minutes, is_active
         FROM doctor_shifts
         WHERE doctor_id IN (${placeholders}) AND is_active = 1`,
        docIds
      );

      const [booked] = await dbPool.execute(
        `SELECT doctor_id, DATE_FORMAT(slot_start, '%Y-%m-%d %H:%i:%s') AS slot_start
         FROM appointments
         WHERE doctor_id IN (${placeholders})
           AND DATE(slot_start) BETWEEN ? AND ?
           AND status IN ('SCHEDULED','CHECKED_IN','IN_CONSULTATION')`,
        [...docIds, fromDate, toDate]
      );

      const bookedMap = new Map();
      for (const b of booked) {
        const set = bookedMap.get(b.doctor_id) || new Set();
        set.add(b.slot_start);
        bookedMap.set(b.doctor_id, set);
      }

      const shiftsByDoc = new Map();
      for (const s of shifts) {
        const list = shiftsByDoc.get(s.doctor_id) || [];
        list.push(s);
        shiftsByDoc.set(s.doctor_id, list);
      }

      const availableDoctors = doctors
        .map((doc) => {
          const docShifts = shiftsByDoc.get(doc.id) || [];
          const docBooked = bookedMap.get(doc.id) || new Set();
          const allSlots = buildSlotsForRange(docShifts, fromDate, toDate);
          const openSlots = allSlots.filter((slot) => !docBooked.has(slot));
          return {
            ...doc,
            open_slot_count: openSlots.length,
            sample_slots: openSlots.slice(0, 6),
          };
        })
        .filter((doc) => doc.open_slot_count > 0);

      res.json({ doctors: availableDoctors });
    } catch (err) {
      next(err);
    }
  });

  router.get('/doctors/:doctorId/slots', authenticateJwt, async (req, res, next) => {
    try {
      const doctorId = Number(req.params.doctorId);
      const fromDate = String(req.query.fromDate || '').trim();
      const toDate = String(req.query.toDate || fromDate).trim();

      if (!Number.isInteger(doctorId) || doctorId <= 0) {
        return res.status(400).json({ message: 'Invalid doctorId.' });
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        return res.status(400).json({ message: 'fromDate and toDate (YYYY-MM-DD) are required.' });
      }

      const [shifts] = await dbPool.execute(
        `SELECT id, day_of_week, start_time, end_time, slot_minutes
         FROM doctor_shifts
         WHERE doctor_id = ? AND is_active = 1
         ORDER BY day_of_week, start_time`,
        [doctorId]
      );

      if (shifts.length === 0) {
        return res.json({ slots: [] });
      }

      const [bookedRows] = await dbPool.execute(
        `SELECT DATE_FORMAT(slot_start, '%Y-%m-%d %H:%i:%s') AS slot_start, COUNT(*) AS booked_count
         FROM appointments
         WHERE doctor_id = ?
           AND DATE(slot_start) BETWEEN ? AND ?
           AND status IN ('SCHEDULED','CHECKED_IN','IN_CONSULTATION','COMPLETED')
         GROUP BY slot_start`,
        [doctorId, fromDate, toDate]
      );

      const bookedMap = new Map(bookedRows.map((r) => [r.slot_start, Number(r.booked_count)]));
      const cap = 1; // Change if you add max_patients_per_slot to doctor_shifts
      const slots = [];

      const [fy, fm, fd] = fromDate.split('-').map(Number);
      const [ty, tm, td] = toDate.split('-').map(Number);
      const start = new Date(fy, fm - 1, fd);
      const end = new Date(ty, tm - 1, td);

      for (let cur = new Date(start); cur <= end; cur.setDate(cur.getDate() + 1)) {
        const ymd = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
        const dow = cur.getDay();

        for (const s of shifts.filter((sh) => Number(sh.day_of_week) === dow)) {
          const [sh, sm] = String(s.start_time).split(':').map(Number);
          const [eh, em] = String(s.end_time).split(':').map(Number);
          const step = Math.max(5, Number(s.slot_minutes) || 15);

          let mins = sh * 60 + (sm || 0);
          const endMins = eh * 60 + (em || 0);

          while (mins + step <= endMins) {
            const hh = String(Math.floor(mins / 60)).padStart(2, '0');
            const mm = String(mins % 60).padStart(2, '0');
            const slotStart = `${ymd} ${hh}:${mm}:00`;
            const bookedCount = bookedMap.get(slotStart) || 0;

            slots.push({
              shift_id: s.id,
              date: ymd,
              day_of_week: dow,
              slot_start: slotStart,
              booked_count: bookedCount,
              max_capacity: cap,
              remaining: Math.max(0, cap - bookedCount),
              is_available: bookedCount < cap,
            });
            mins += step;
          }
        }
      }

      res.json({ slots });
    } catch (err) {
      next(err);
    }
  });

  return router;
}

module.exports = { createProfileRoutes };
