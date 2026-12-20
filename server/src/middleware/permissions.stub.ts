/**
 * STUB — Assigned to Rana Muhammad Ahmad (`US-09` — Role-Based Access Control Matrix).
 * Branch: `feature/US-09-rolebased-access-control`
 *
 * Ahmed Tahir does NOT implement US-09. This file defines only the contract interface
 * so Sprint 1 modules compile cleanly without blocking teammates.
 */
import type { RequestHandler } from 'express';

export type PermissionAction =
  | 'SEARCH_DOCTORS'
  | 'AI_CHAT'
  | 'BOOK_APPOINTMENT'
  | 'PAY_APPOINTMENT'
  | 'RESCHEDULE_APPOINTMENT'
  | 'CANCEL_APPOINTMENT'
  | 'OWN_PROFILE'
  | 'OWN_HISTORY'
  | 'DOCTOR_VERIFICATION_STATUS'
  | 'DOCTOR_MANAGE_PROFILE'
  | 'DOCTOR_MANAGE_SCHEDULE'
  | 'DOCTOR_MANAGE_QUEUE'
  | 'DOCTOR_WRITE_PRESCRIPTION'
  | 'DOCTOR_VIEW_PATIENT_HISTORY'
  | 'ADMIN_VERIFY_DOCTORS'
  | 'ADMIN_MANAGE_USERS'
  | 'ADMIN_PAYMENTS_DISPUTES'
  | 'ADMIN_KPIS';

export interface AccountSubject {
  readonly userId: string;
  readonly role: 'PATIENT' | 'DOCTOR' | 'ADMIN';
  readonly accountStatus:
    | 'LIMITED'
    | 'ACTIVE'
    | 'PENDING_VERIFICATION'
    | 'REJECTED'
    | 'APPROVED'
    | 'SUSPENDED';
}

export type PermissionEvaluator = (account: AccountSubject, action: PermissionAction) => boolean;

/**
 * Placeholder middleware factory for Rana's US-09 implementation.
 */
export type RequirePermissionFactory = (action: PermissionAction) => RequestHandler;
