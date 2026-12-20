export type OtpPurposeType =
  | 'PATIENT_LOGIN'
  | 'PHONE_VERIFY'
  | 'DOCTOR_REGISTER'
  | 'STAFF_STEP_UP'
  | 'PASSWORD_RESET';

export type UserRoleType = 'PATIENT' | 'DOCTOR' | 'ADMIN';

export type AccountStatusType =
  | 'LIMITED'
  | 'ACTIVE'
  | 'PENDING_VERIFICATION'
  | 'REJECTED'
  | 'APPROVED'
  | 'SUSPENDED';

export interface AuthUserRecord {
  userId: string;
  role: UserRoleType;
  accountStatus: AccountStatusType;
  fullName: string | null;
  phoneE164: string | null;
  phoneVerifiedAt: Date | null;
  preferredLanguage: string;
  patientCode: string | null;
  createdAt: Date;
}

export interface OtpCodeRecord {
  otpId: string;
  phoneE164: string;
  userId: string | null;
  purpose: OtpPurposeType;
  codeHash: string;
  attemptsLeft: number;
  expiresAt: Date;
  consumedAt: Date | null;
  smsFailed: boolean;
  requestIp: string;
  createdAt: Date;
}

export interface SessionRecord {
  sessionId: string;
  userId: string;
  familyId: string;
  refreshTokenHash: string;
  userAgent: string | null;
  lastActiveAt: Date;
  expiresAt: Date;
  rotatedAt: Date | null;
  revokedAt: Date | null;
}

export interface AuthRepository {
  countRecentOtpsByPhone(phoneE164: string, since: Date): Promise<number>;
  countRecentOtpsByIp(requestIp: string, since: Date): Promise<number>;
  countRecentOtpsByPhonePurpose(
    phoneE164: string,
    purpose: OtpPurposeType,
    since: Date,
  ): Promise<number>;
  findLatestOtpByPhonePurpose(
    phoneE164: string,
    purpose: OtpPurposeType,
  ): Promise<OtpCodeRecord | null>;
  invalidateActiveOtps(phoneE164: string, purpose: OtpPurposeType, now: Date): Promise<void>;
  createOtp(data: {
    phoneE164: string;
    userId: string | null;
    purpose: OtpPurposeType;
    codeHash: string;
    expiresAt: Date;
    requestIp: string;
    createdAt: Date;
  }): Promise<OtpCodeRecord>;
  findOtpById(otpId: string): Promise<OtpCodeRecord | null>;
  markOtpSmsFailed(otpId: string, now: Date): Promise<void>;
  decrementOtpAttempts(otpId: string, now: Date): Promise<number>;
  consumeOtpAtomic(otpId: string, now: Date): Promise<boolean>;

  findUserByPhone(phoneE164: string): Promise<AuthUserRecord | null>;
  findUserById(userId: string): Promise<AuthUserRecord | null>;
  createActivePatient(data: {
    phoneE164: string;
    patientCode: string;
    now: Date;
  }): Promise<AuthUserRecord>;
  updatePatientFullName(userId: string, fullName: string): Promise<AuthUserRecord>;

  createSession(data: {
    userId: string;
    familyId: string;
    refreshTokenHash: string;
    userAgent: string | null;
    expiresAt: Date;
    now: Date;
  }): Promise<SessionRecord>;
}
