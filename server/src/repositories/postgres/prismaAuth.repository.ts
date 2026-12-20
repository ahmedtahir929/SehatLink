import type { PrismaClient } from '../../generated/prisma/client';
import type {
  AuthRepository,
  AuthUserRecord,
  OtpCodeRecord,
  OtpPurposeType,
  SessionRecord,
} from '../interfaces/auth.repository';

function mapUser(
  row: {
    userId: string;
    role: string;
    accountStatus: string;
    fullName: string | null;
    phoneE164: string | null;
    phoneVerifiedAt: Date | null;
    preferredLanguage: string;
    createdAt: Date;
    patient?: { patientCode: string } | null;
  },
): AuthUserRecord {
  return {
    userId: row.userId,
    role: row.role as AuthUserRecord['role'],
    accountStatus: row.accountStatus as AuthUserRecord['accountStatus'],
    fullName: row.fullName,
    phoneE164: row.phoneE164,
    phoneVerifiedAt: row.phoneVerifiedAt,
    preferredLanguage: row.preferredLanguage,
    patientCode: row.patient?.patientCode ?? null,
    createdAt: row.createdAt,
  };
}

export class PrismaAuthRepository implements AuthRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async countRecentOtpsByPhone(phoneE164: string, since: Date): Promise<number> {
    return this.prisma.otpCode.count({
      where: {
        phoneE164,
        smsFailed: false,
        createdAt: { gte: since },
      },
    });
  }

  async countRecentOtpsByIp(requestIp: string, since: Date): Promise<number> {
    return this.prisma.otpCode.count({
      where: {
        requestIp,
        smsFailed: false,
        createdAt: { gte: since },
      },
    });
  }

  async countRecentOtpsByPhonePurpose(
    phoneE164: string,
    purpose: OtpPurposeType,
    since: Date,
  ): Promise<number> {
    return this.prisma.otpCode.count({
      where: {
        phoneE164,
        purpose,
        smsFailed: false,
        createdAt: { gte: since },
      },
    });
  }

  async findLatestOtpByPhonePurpose(
    phoneE164: string,
    purpose: OtpPurposeType,
  ): Promise<OtpCodeRecord | null> {
    const row = await this.prisma.otpCode.findFirst({
      where: { phoneE164, purpose, smsFailed: false },
      orderBy: { createdAt: 'desc' },
    });
    return row ? (row as OtpCodeRecord) : null;
  }

  async invalidateActiveOtps(
    phoneE164: string,
    purpose: OtpPurposeType,
    now: Date,
  ): Promise<void> {
    await this.prisma.otpCode.updateMany({
      where: {
        phoneE164,
        purpose,
        consumedAt: null,
      },
      data: { consumedAt: now },
    });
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
    const row = await this.prisma.otpCode.create({
      data: {
        phoneE164: data.phoneE164,
        userId: data.userId,
        purpose: data.purpose,
        codeHash: data.codeHash,
        attemptsLeft: 5,
        expiresAt: data.expiresAt,
        smsFailed: false,
        requestIp: data.requestIp,
        createdAt: data.createdAt,
      },
    });
    return row as OtpCodeRecord;
  }

  async findOtpById(otpId: string): Promise<OtpCodeRecord | null> {
    const row = await this.prisma.otpCode.findUnique({ where: { otpId } });
    return row ? (row as OtpCodeRecord) : null;
  }

  async markOtpSmsFailed(otpId: string, now: Date): Promise<void> {
    await this.prisma.otpCode.update({
      where: { otpId },
      data: { smsFailed: true, consumedAt: now },
    });
  }

  async decrementOtpAttempts(otpId: string, now: Date): Promise<number> {
    const updated = await this.prisma.otpCode.update({
      where: { otpId },
      data: { attemptsLeft: { decrement: 1 } },
      select: { attemptsLeft: true },
    });
    const remaining = Math.max(0, updated.attemptsLeft);
    if (remaining === 0) {
      await this.prisma.otpCode.update({
        where: { otpId },
        data: { consumedAt: now, attemptsLeft: 0 },
      });
    }
    return remaining;
  }

  async consumeOtpAtomic(otpId: string, now: Date): Promise<boolean> {
    const result = await this.prisma.otpCode.updateMany({
      where: {
        otpId,
        consumedAt: null,
        smsFailed: false,
        expiresAt: { gt: now },
      },
      data: { consumedAt: now },
    });
    return result.count === 1;
  }

  async findUserByPhone(phoneE164: string): Promise<AuthUserRecord | null> {
    const row = await this.prisma.user.findUnique({
      where: { phoneE164 },
      include: { patient: { select: { patientCode: true } } },
    });
    return row ? mapUser(row) : null;
  }

  async findUserById(userId: string): Promise<AuthUserRecord | null> {
    const row = await this.prisma.user.findUnique({
      where: { userId },
      include: { patient: { select: { patientCode: true } } },
    });
    return row ? mapUser(row) : null;
  }

  async createActivePatient(data: {
    phoneE164: string;
    patientCode: string;
    now: Date;
  }): Promise<AuthUserRecord> {
    const row = await this.prisma.user.create({
      data: {
        role: 'PATIENT',
        accountStatus: 'ACTIVE',
        phoneE164: data.phoneE164,
        phoneVerifiedAt: data.now,
        preferredLanguage: 'en',
        patient: {
          create: {
            patientCode: data.patientCode,
          },
        },
      },
      include: { patient: { select: { patientCode: true } } },
    });
    return mapUser(row);
  }

  async updatePatientFullName(userId: string, fullName: string): Promise<AuthUserRecord> {
    const row = await this.prisma.user.update({
      where: { userId },
      data: { fullName },
      include: { patient: { select: { patientCode: true } } },
    });
    return mapUser(row);
  }

  async createSession(data: {
    userId: string;
    familyId: string;
    refreshTokenHash: string;
    userAgent: string | null;
    expiresAt: Date;
    now: Date;
  }): Promise<SessionRecord> {
    const row = await this.prisma.session.create({
      data: {
        userId: data.userId,
        familyId: data.familyId,
        refreshTokenHash: data.refreshTokenHash,
        userAgent: data.userAgent,
        lastActiveAt: data.now,
        expiresAt: data.expiresAt,
      },
    });
    return row as SessionRecord;
  }
}
