-- SehatLink (F26SE056) — PostgreSQL Extensions, Constraints & Append-Only Triggers
-- Complements Prisma schema.prisma to enforce every rule verified in SDS Table 78.
-- Run after `prisma db push` or as custom SQL migration in Docker/CI.

CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- 1. Account invariants (SDS Table 17)
ALTER TABLE users
  DROP CONSTRAINT IF EXISTS chk_only_patient_limited,
  ADD CONSTRAINT chk_only_patient_limited
    CHECK (account_status <> 'LIMITED' OR role = 'PATIENT');

ALTER TABLE users
  DROP CONSTRAINT IF EXISTS chk_active_patient_phone_verified,
  ADD CONSTRAINT chk_active_patient_phone_verified
    CHECK (NOT (role = 'PATIENT' AND account_status = 'ACTIVE' AND phone_verified_at IS NULL));

-- 2. Doctor application checklist invariants (SDS Table 30)
ALTER TABLE doctor_applications
  DROP CONSTRAINT IF EXISTS chk_approval_requires_checklist_and_note,
  ADD CONSTRAINT chk_approval_requires_checklist_and_note
    CHECK (
      status <> 'APPROVED' OR (
        name_dob_checked = true AND
        cnic_checked = true AND
        pmdc_checked = true AND
        review_note IS NOT NULL AND length(btrim(review_note)) > 0
      )
    );

ALTER TABLE doctor_applications
  DROP CONSTRAINT IF EXISTS chk_rejection_requires_reason,
  ADD CONSTRAINT chk_rejection_requires_reason
    CHECK (status <> 'REJECTED' OR rejection_reason IS NOT NULL);

-- 3. At most one active suspension per user (SDS Table 32)
CREATE UNIQUE INDEX IF NOT EXISTS uq_active_suspension_per_user
  ON suspensions (user_id)
  WHERE lifted_at IS NULL;

-- 4. Weekly schedule & leave invariants (SDS Tables 33 & 34)
ALTER TABLE weekly_schedules
  DROP CONSTRAINT IF EXISTS chk_schedule_end_after_start,
  ADD CONSTRAINT chk_schedule_end_after_start CHECK (end_time > start_time);

ALTER TABLE weekly_schedules
  DROP CONSTRAINT IF EXISTS chk_schedule_break_inside_hours,
  ADD CONSTRAINT chk_schedule_break_inside_hours
    CHECK (
      (break_start IS NULL AND break_end IS NULL) OR
      (break_start IS NOT NULL AND break_end IS NOT NULL AND break_start >= start_time AND break_end <= end_time AND break_end > break_start)
    );

ALTER TABLE doctor_leaves
  DROP CONSTRAINT IF EXISTS chk_leave_date_range,
  ADD CONSTRAINT chk_leave_date_range CHECK (end_date >= start_date);

-- 5. Slot invariants & GiST exclusion preventing overlapping non-withdrawn slots (SDS Table 35)
ALTER TABLE slots
  DROP CONSTRAINT IF EXISTS chk_held_slot_metadata,
  ADD CONSTRAINT chk_held_slot_metadata
    CHECK (status <> 'HELD' OR (held_by IS NOT NULL AND hold_expires_at IS NOT NULL));

ALTER TABLE slots
  DROP CONSTRAINT IF EXISTS ex_no_overlapping_doctor_slots,
  ADD CONSTRAINT ex_no_overlapping_doctor_slots
    EXCLUDE USING gist (
      doctor_id WITH =,
      tstzrange(starts_at, ends_at, '[)') WITH &&
    )
    WHERE (status <> 'WITHDRAWN');

-- Partial index for fast free-slot lookup (SDS Section 10.1)
CREATE INDEX IF NOT EXISTS idx_free_slots_by_doctor_time
  ON slots (doctor_id, starts_at)
  WHERE status = 'FREE';

-- 6. Appointment double-booking protection (SDS Table 36, REL-03)
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_live_appointment_per_slot
  ON appointments (slot_id)
  WHERE status NOT IN ('CANCELLED', 'EXPIRED');

ALTER TABLE appointments
  DROP CONSTRAINT IF EXISTS ex_no_overlapping_patient_appointments,
  ADD CONSTRAINT ex_no_overlapping_patient_appointments
    EXCLUDE USING gist (
      patient_id WITH =,
      tstzrange(starts_at, ends_at, '[)') WITH &&
    )
    WHERE (status NOT IN ('CANCELLED', 'EXPIRED'));

-- 7. Queue: at most one patient IN_CONSULTATION per doctor (SDS Table 37)
CREATE UNIQUE INDEX IF NOT EXISTS uq_one_in_consultation_per_doctor
  ON queue_entries (doctor_id, queue_date)
  WHERE status = 'IN_CONSULTATION';

-- 8. Escrow settlement & dispute invariants (SDS Tables 40 & 43)
ALTER TABLE payments
  DROP CONSTRAINT IF EXISTS chk_settlement_after_decision,
  ADD CONSTRAINT chk_settlement_after_decision
    CHECK (settlement_status = 'NOT_STARTED' OR status IN ('RELEASED', 'REFUNDED'));

CREATE UNIQUE INDEX IF NOT EXISTS uq_one_open_dispute_per_payment
  ON disputes (payment_id)
  WHERE status = 'OPEN';

ALTER TABLE disputes
  DROP CONSTRAINT IF EXISTS chk_resolved_dispute_fields,
  ADD CONSTRAINT chk_resolved_dispute_fields
    CHECK (
      status <> 'RESOLVED' OR (
        resolution IS NOT NULL AND
        resolution_note IS NOT NULL AND length(btrim(resolution_note)) > 0 AND
        resolved_by IS NOT NULL
      )
    );

-- 9. Review & rating bounds (SDS Tables 46 & 47)
ALTER TABLE reviews
  DROP CONSTRAINT IF EXISTS chk_review_stars_range,
  ADD CONSTRAINT chk_review_stars_range CHECK (stars BETWEEN 1 AND 5);

ALTER TABLE patient_ratings
  DROP CONSTRAINT IF EXISTS chk_patient_rating_stars_range,
  ADD CONSTRAINT chk_patient_rating_stars_range CHECK (stars BETWEEN 1 AND 5);

-- 10. Append-only triggers on audit_logs & payment_state_history (SDS Table 78, REL-05, AC-39.4)
CREATE OR REPLACE FUNCTION reject_append_only_mutation()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'Table % is append-only; % operations are forbidden.', TG_TABLE_NAME, TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();

DROP TRIGGER IF EXISTS trg_payment_state_history_immutable ON payment_state_history;
CREATE TRIGGER trg_payment_state_history_immutable
  BEFORE UPDATE OR DELETE ON payment_state_history
  FOR EACH ROW EXECUTE FUNCTION reject_append_only_mutation();
