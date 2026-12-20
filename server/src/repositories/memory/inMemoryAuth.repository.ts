import { randomUUID } from 'crypto';
import type {
  AccountStatusType,
  AuthRepository,
  AuthUserRecord,
  OtpCodeRecord,
  OtpPurposeType,
  SessionRecord,
} from '../interfaces/auth.repository';

export class InMemoryAuthRepository implements AuthRepository {
  readonly users = new Map<string, AuthUserRecord>();
  readonly otps = new Map<string, OtpCodeRecord>();
  readonly sessions = new Map<string, SessionRecord>();

  seedUser(partial: Partial<AuthUserRecord> & { phoneE164: string }): AuthUserRecord {
    const record: AuthUserRecord = {
      userId: partial.userId ?? randomUUID(),
      role: partial.role ?? 'PATIENT',
      accountStatus: partial.accountStatus ?? 'ACTIVE',
      fullName: partial.fullName ?? null,
      phoneE164: partial.phoneE164,
      phoneVerifiedAt: partial.phoneVerifiedAt ?? new Date(),
      preferredLanguage: partial.preferredLanguage ?? 'en',
      patientCode: partial.patientCode ?? `SL-${Math.floor(1000000 + Math.random() * 8999999)}`,
      createdAt: partial.createdAt ?? new Date(),
    };
    this.users.set(record.userId, record);
    return record;
  }

  async countRecentOtpsByPhone(phoneE164: string, since: Date): Promise<number> {
    let count = 0;
    for (const otp of this.otps.values()) {
      if (otp.phoneE164 === phoneE164 && !otp.smsFailed && otp.createdAt >= since) {
        count += 1;
      }
    }
    return count;
  }

  async countRecentOtpsByIp(requestIp: string, since: Date): Promise<number> {
    let count = 0;
    for (const otp of this.otps.values()) {
      if (otp.requestIp === requestIp && !otp.smsFailed && otp.createdAt >= since) {
        count += 1;
      }
    }
    return count;
  }

  async countRecentOtpsByPhonePurpose(
    phoneE164: string,
    purpose: OtpPurposeType,
    since: Date,
  ): Promise<number> {
    let count = 0;
    for (const otp of this.otps.values()) {
      if (
        otp.phoneE164 === phoneE164 &&
        otp.purpose === purpose &&
        !otp.smsFailed &&
        otp.createdAt >= since
      ) {
        count += 1;
      }
    }
    return count;
  }

  async findLatestOtpByPhonePurpose(
    phoneE164: string,
    purpose: OtpPurposeType,
  ): Promise<OtpCodeRecord | null> {
    let latest: OtpCodeRecord | null = null;
    for (const otp of this.otps.values()) {
      if (otp.phoneE164 === phoneE164 && otp.purpose === purpose && !otp.smsFailed) {
        if (!latest || otp.createdAt > latest.createdAt) {
          latest = otp;
        }
      }
    }
    return latest ? { ...latest } : null;
  }

  async invalidateActiveOtps(
    phoneE164: string,
    purpose: OtpPurposeType,
    now: Date,
  ): Promise<void> {
    for (const otp of this.otps.values()) {
      if (otp.phoneE164 === phoneE164 && otp.purpose === purpose && otp.consumedAt === null) {
        otp.consumedAt = now;
      }
    }
  }

  async createOtp(data: {
    phoneE164: string;
    userId: string | null;
    purpose: OtpPurposeType;
    codeHash: string;
    expiresAt: Date;
    requestIp: string;
    createdAt: Date;
  }): Promise<OtpCodeRecord> {
    const record: OtpCodeRecord = {
      otpId: randomUUID(),
      phoneE164: data.phoneE164,
      userId: data.userId,
      purpose: data.purpose,
      codeHash: data.codeHash,
      attemptsLeft: 5,
      expiresAt: data.expiresAt,
      consumedAt: null,
      smsFailed: false,
      requestIp: data.requestIp,
      createdAt: data.createdAt,
    };
    this.otps.set(record.otpId, record);
    return { ...record };
  }

  async findOtpById(otpId: string): Promise<OtpCodeRecord | null> {
    const found = this.otps.get(otpId);
    return found ? { ...found } : null;
  }

  async markOtpSmsFailed(otpId: string, now: Date): Promise<void> {
    const found = this.otps.get(otpId);
    if (found) {
      found.smsFailed = true;
      found.consumedAt = now;
    }
  }

  async decrementOtpAttempts(otpId: string, now: Date): Promise<number> {
    const found = this.otps.get(otpId);
    if (!found) {
      return 0;
    }
    found.attemptsLeft = Math.max(0, found.attemptsLeft - 1);
    if (found.attemptsLeft === 0) {
      found.consumedAt = now;
    }
    return found.attemptsLeft;
  }

  async consumeOtpAtomic(otpId: string, now: Date): Promise<boolean> {
    const found = this.otps.get(otpId);
    if (!found || found.smsFailed || found.consumedAt !== null || found.expiresAt <= now) {
      return false;
    }
    found.consumedAt = now;
    return true;
  }

  async findUserByPhone(phoneE164: string): Promise<AuthUserRecord | null> {
    for (const user of this.users.values()) {
      if (user.phoneE164 === phoneE164) {
        return { ...user };
      }
    }
    return null;
  }

  async findUserById(userId: string): Promise<AuthUserRecord | null> {
    const found = this.users.get(userId);
    return found ? { ...found } : null;
  }

  async createActivePatient(data: {
    phoneE164: string;
    patientCode: string;
    now: Date;
  }): Promise<AuthUserRecord> {
    const record: AuthUserRecord = {
      userId: randomUUID(),
      role: 'PATIENT',
      accountStatus: 'ACTIVE' as AccountStatusType,
      fullName: null,
      phoneE164: data.phoneE164,
      phoneVerifiedAt: data.now,
      preferredLanguage: 'en',
      patientCode: data.patientCode,
      createdAt: data.now,
    };
    this.users.set(record.userId, record);
    return { ...record };
  }

  async updatePatientFullName(userId: string, fullName: string): Promise<AuthUserRecord> {
    const found = this.users.get(userId);
    if (!found) {
      throw new Error('User not found');
    }
    found.fullName = fullName;
    return { ...found };
  }

  async createSession(data: {
    userId: string;
    familyId: string;
    refreshTokenHash: string;
    userAgent: string | null;
    expiresAt: Date;
    now: Date;
  }): Promise<SessionRecord> {
    const record: SessionRecord = {
      sessionId: randomUUID(),
      userId: data.userId,
      familyId: data.familyId,
      refreshTokenHash: data.refreshTokenHash,
      userAgent: data.userAgent,
      lastActiveAt: data.now,
      expiresAt: data.expiresAt,
      rotatedAt: null,
      revokedAt: null,
    };
    this.sessions.set(record.sessionId, record);
    return { ...record };
  }
}
