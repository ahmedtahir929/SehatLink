import type { PrismaClient } from '../../generated/prisma/client';
import type {
  CreateDoctorApplicationInput,
  DoctorRegistrationRepository,
  DoctorRegistrationResult,
  DuplicateDoctorFields,
  EmailVerifyTokenRecord,
  SpecializationRecord,
} from '../interfaces/doctorRegistration.repository';

export class PrismaDoctorRegistrationRepository implements DoctorRegistrationRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async listSpecializations(): Promise<SpecializationRecord[]> {
    return this.prisma.specialization.findMany({
      orderBy: { nameEn: 'asc' },
    });
  }

  async findSpecializationBySlug(slug: string): Promise<SpecializationRecord | null> {
    return this.prisma.specialization.findUnique({ where: { slug } });
  }

  async checkDuplicates(input: {
    cnicHash?: string;
    pmdcNumber?: string;
    email?: string;
    phoneE164?: string;
  }): Promise<DuplicateDoctorFields> {
    const [cnicHit, pmdcHit, emailHit, phoneHit] = await Promise.all([
      input.cnicHash
        ? this.prisma.doctor.findUnique({ where: { cnicHash: input.cnicHash }, select: { doctorId: true } })
        : Promise.resolve(null),
      input.pmdcNumber
        ? this.prisma.doctor.findUnique({ where: { pmdcNumber: input.pmdcNumber }, select: { doctorId: true } })
        : Promise.resolve(null),
      input.email
        ? this.prisma.user.findFirst({
            where: { role: 'DOCTOR', email: input.email },
            select: { userId: true },
          })
        : Promise.resolve(null),
      input.phoneE164
        ? this.prisma.user.findUnique({
            where: { phoneE164: input.phoneE164 },
            select: { userId: true },
          })
        : Promise.resolve(null),
    ]);

    return {
      cnic: Boolean(cnicHit),
      pmdcNumber: Boolean(pmdcHit),
      email: Boolean(emailHit),
      phone: Boolean(phoneHit),
    };
  }

  async createDoctorApplication(
    input: CreateDoctorApplicationInput,
  ): Promise<DoctorRegistrationResult> {
    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          role: 'DOCTOR',
          accountStatus: 'PENDING_VERIFICATION',
          fullName: input.fullName,
          email: input.email,
          phoneE164: input.phoneE164,
          phoneVerifiedAt: input.termsAcceptedAt,
          preferredLanguage: 'en',
        },
      });

      await tx.staffCredential.create({
        data: {
          userId: user.userId,
          passwordHash: input.passwordHash,
          failedAttempts: 0,
        },
      });

      await tx.doctor.create({
        data: {
          doctorId: user.userId,
          cnicEncrypted: new Uint8Array(input.cnicEncrypted),
          cnicHash: input.cnicHash,
          pmdcNumber: input.pmdcNumber,
          dateOfBirth: input.dateOfBirth,
          yearsExperience: input.yearsExperience,
          termsAcceptedAt: input.termsAcceptedAt,
        },
      });

      await tx.doctorSpecialization.create({
        data: {
          doctorId: user.userId,
          specializationId: input.specializationId,
        },
      });

      const application = await tx.doctorApplication.create({
        data: {
          doctorId: user.userId,
          versionNo: 1,
          status: 'SUBMITTED',
          submittedAt: input.termsAcceptedAt,
          documents: {
            create: input.documents.map((doc) => ({
              type: doc.type,
              storageKey: doc.storageKey,
              mimeType: doc.mimeType,
              sizeBytes: doc.sizeBytes,
            })),
          },
        },
      });

      await tx.oneTimeToken.create({
        data: {
          userId: user.userId,
          purpose: 'EMAIL_VERIFY',
          tokenHash: input.emailVerifyTokenHash,
          expiresAt: input.emailVerifyExpiresAt,
        },
      });

      await tx.auditLog.create({
        data: {
          actorId: user.userId,
          action: 'DOCTOR_REGISTERED',
          entityType: 'doctor_applications',
          entityId: application.applicationId,
          details: { status: 'SUBMITTED', versionNo: 1 },
          requestId: input.requestId,
        },
      });

      await tx.outboxEvent.create({
        data: {
          eventType: 'DOCTOR_APPLICATION_SUBMITTED',
          aggregateId: application.applicationId,
          payload: {
            doctorId: user.userId,
            applicationId: application.applicationId,
          },
        },
      });

      return {
        doctorId: user.userId,
        applicationId: application.applicationId,
        accountStatus: 'PENDING_VERIFICATION',
        applicationStatus: 'SUBMITTED',
      };
    });
  }

  async findEmailVerifyToken(tokenHash: string): Promise<EmailVerifyTokenRecord | null> {
    const row = await this.prisma.oneTimeToken.findFirst({
      where: { tokenHash, purpose: 'EMAIL_VERIFY' },
      select: {
        tokenId: true,
        userId: true,
        tokenHash: true,
        expiresAt: true,
        usedAt: true,
      },
    });
    return row;
  }

  async markEmailVerified(tokenId: string, userId: string, now: Date): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.oneTimeToken.update({
        where: { tokenId },
        data: { usedAt: now },
      });
      await tx.staffCredential.update({
        where: { userId },
        data: { emailVerifiedAt: now },
      });
    });
  }
}
