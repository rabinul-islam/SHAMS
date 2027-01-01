import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { GLOBAL_TOKENS, ROLE_PALETTES } from '../../theme/roleThemes';

export interface MedicationDraft {
  drugName: string;
  dosage: string;
  frequency: string;
  duration: string;
  quantity: number;
}

interface DoctorPrescriptionScreenProps {
  apiBaseUrl: string;
  authToken: string;
  patientId: number;
  patientName: string;
  appointmentId?: number | null;
}

/**
 * Clinical workspace screen for doctors to log diagnosis, vitals, consultation notes,
 * and structured medication prescriptions via `/api/emr/encounters`.
 *
 * @param props API configuration, bearer token, and active patient context.
 */
export function DoctorPrescriptionScreen({
  apiBaseUrl,
  authToken,
  patientId,
  patientName,
  appointmentId = null,
}: DoctorPrescriptionScreenProps) {
  const palette = ROLE_PALETTES.DOCTOR;
  const [diagnosis, setDiagnosis] = useState('');
  const [bloodPressure, setBloodPressure] = useState('120/80');
  const [heartRate, setHeartRate] = useState('76');
  const [consultationNotes, setConsultationNotes] = useState('');
  const [instructions, setInstructions] = useState('Take after meals with water.');
  const [medications, setMedications] = useState<MedicationDraft[]>([
    { drugName: '', dosage: '500mg', frequency: 'BID', duration: '5 days', quantity: 10 },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  /**
   * Appends an empty medication row to the active prescription list.
   */
  function addMedicationRow() {
    setMedications((prev) => [
      ...prev,
      { drugName: '', dosage: '', frequency: '', duration: '', quantity: 1 },
    ]);
  }

  /**
   * Updates a single field on a medication draft row.
   *
   * @param index Row index in `medications`.
   * @param field Target medication property.
   * @param value New field value.
   */
  function updateMedication(
    index: number,
    field: keyof MedicationDraft,
    value: string | number
  ) {
    setMedications((prev) =>
      prev.map((row, idx) => (idx === index ? { ...row, [field]: value } : row))
    );
  }

  /**
   * Removes a medication row by index.
   *
   * @param index Row index to remove.
   */
  function removeMedication(index: number) {
    setMedications((prev) => prev.filter((_, idx) => idx !== index));
  }

  /**
   * Persists the EMR encounter and linked prescription items to MySQL.
   */
  async function handleSaveEncounter() {
    if (!diagnosis.trim()) {
      setErrorMessage('Diagnosis is required before saving.');
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);
    setSubmitting(true);

    try {
      const validMeds = medications.filter((m) => m.drugName.trim().length > 0);
      const res = await fetch(`${apiBaseUrl}/emr/encounters`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          patientId,
          appointmentId,
          diagnosis: diagnosis.trim(),
          vitals: { bp: bloodPressure.trim(), hr: Number(heartRate) || null },
          consultationNotes: consultationNotes.trim(),
          instructions: instructions.trim(),
          medications: validMeds,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.message || 'Failed to save encounter.');
      }

      setStatusMessage(
        `Saved EMR #${data.recordId}${
          data.prescriptionId ? ` and Prescription #${data.prescriptionId}` : ''
        }.`
      );
      setDiagnosis('');
      setConsultationNotes('');
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Unable to save encounter.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <Text style={styles.heading}>Encounter & Prescription — {patientName}</Text>
        <Text style={styles.muted}>Patient ID: #{patientId}</Text>

        <TextInput
          value={diagnosis}
          onChangeText={setDiagnosis}
          placeholder="Primary diagnosis (e.g., Acute Pharyngitis)"
          style={styles.input}
        />

        <View style={styles.row}>
          <TextInput
            value={bloodPressure}
            onChangeText={setBloodPressure}
            placeholder="BP (mmHg)"
            style={[styles.input, styles.half]}
          />
          <TextInput
            value={heartRate}
            onChangeText={setHeartRate}
            placeholder="HR (bpm)"
            keyboardType="numeric"
            style={[styles.input, styles.half]}
          />
        </View>

        <TextInput
          value={consultationNotes}
          onChangeText={setConsultationNotes}
          placeholder="Consultation notes & clinical findings"
          multiline
          style={[styles.input, styles.textArea]}
        />
      </View>

      <View style={styles.card}>
        <View style={styles.rowBetween}>
          <Text style={styles.heading}>Medications</Text>
          <Pressable
            onPress={addMedicationRow}
            style={[styles.secondaryBtn, { borderColor: palette.accent }]}
          >
            <Text style={{ color: palette.accent, fontWeight: '700', fontSize: 13 }}>
              + Add Drug
            </Text>
          </Pressable>
        </View>

        {medications.map((med, idx) => (
          <View key={idx} style={styles.medCard}>
            <View style={styles.row}>
              <TextInput
                value={med.drugName}
                onChangeText={(v) => updateMedication(idx, 'drugName', v)}
                placeholder="Drug name"
                style={[styles.input, styles.half]}
              />
              <TextInput
                value={med.dosage}
                onChangeText={(v) => updateMedication(idx, 'dosage', v)}
                placeholder="Dosage (e.g., 500mg)"
                style={[styles.input, styles.half]}
              />
            </View>
            <View style={styles.row}>
              <TextInput
                value={med.frequency}
                onChangeText={(v) => updateMedication(idx, 'frequency', v)}
                placeholder="Frequency (e.g., BID)"
                style={[styles.input, styles.third]}
              />
              <TextInput
                value={med.duration}
                onChangeText={(v) => updateMedication(idx, 'duration', v)}
                placeholder="Duration (e.g., 5 days)"
                style={[styles.input, styles.third]}
              />
              <TextInput
                value={String(med.quantity)}
                onChangeText={(v) => updateMedication(idx, 'quantity', Number(v) || 1)}
                placeholder="Qty"
                keyboardType="numeric"
                style={[styles.input, styles.qty]}
              />
            </View>
            {medications.length > 1 ? (
              <Pressable onPress={() => removeMedication(idx)}>
                <Text style={{ color: GLOBAL_TOKENS.dangerFg, fontSize: 12, fontWeight: '600' }}>
                  Remove row
                </Text>
              </Pressable>
            ) : null}
          </View>
        ))}

        <TextInput
          value={instructions}
          onChangeText={setInstructions}
          placeholder="Dispensing / patient instructions"
          style={styles.input}
        />

        {errorMessage ? <Text style={styles.error}>{errorMessage}</Text> : null}
        {statusMessage ? <Text style={styles.success}>{statusMessage}</Text> : null}

        <Pressable
          onPress={handleSaveEncounter}
          disabled={submitting}
          style={[styles.primaryBtn, { backgroundColor: palette.accent }]}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.primaryBtnText}>Save EMR & Prescription</Text>
          )}
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 16 },
  card: {
    backgroundColor: GLOBAL_TOKENS.card,
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusLg,
    padding: 18,
    gap: 12,
  },
  heading: { fontSize: 16, fontWeight: '700', color: GLOBAL_TOKENS.foreground },
  muted: { fontSize: 13, color: GLOBAL_TOKENS.mutedFg },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  half: { flex: 1, minWidth: 160 },
  third: { flex: 1, minWidth: 120 },
  qty: { width: 76 },
  input: {
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: GLOBAL_TOKENS.foreground,
    backgroundColor: '#FFFFFF',
  },
  textArea: { minHeight: 84, textAlignVertical: 'top' },
  medCard: {
    borderWidth: 1,
    borderColor: GLOBAL_TOKENS.border,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    padding: 12,
    gap: 10,
    backgroundColor: GLOBAL_TOKENS.background,
  },
  secondaryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    borderWidth: 1,
  },
  primaryBtn: {
    paddingVertical: 12,
    borderRadius: GLOBAL_TOKENS.radiusSm,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
  error: { color: GLOBAL_TOKENS.dangerFg, fontSize: 13 },
  success: { color: GLOBAL_TOKENS.successFg, fontSize: 13, fontWeight: '600' },
});
