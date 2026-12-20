import { randomUUID } from 'crypto';
import type {
  CreateDoctorApplicationInput,
  DoctorRegistrationRepository,
  DoctorRegistrationResult,
  DuplicateDoctorFields,
  EmailVerifyTokenRecord,
  SpecializationRecord,
} from '../interfaces/doctorRegistration.repository';

export const SEEDED_SPECIALIZATIONS: SpecializationRecord[] = [
  { specializationId: 1, slug: 'general-physician', nameEn: 'General Physician', nameUr: 'جنرل فزیشن' },
  { specializationId: 2, slug: 'pediatrician', nameEn: 'Pediatrician', nameUr: 'ماہر اطفال' },
  { specializationId: 3, slug: 'cardiologist', nameEn: 'Cardiologist', nameUr: 'ماہر قلب' },
  { specializationId: 4, slug: 'dermatologist', nameEn: 'Dermatologist', nameUr: 'ماہر جلد' },
  { specializationId: 5, slug: 'gynecologist', nameEn: 'Gynecologist', nameUr: 'ماہر امراض نسواں' },
  { specializationId: 6, slug: 'orthopedic-surgeon', nameEn: 'Orthopedic Surgeon', nameUr: 'ماہر ہڈیاں و جوڑ' },
  { specializationId: 7, slug: 'neurologist', nameEn: 'Neurologist', nameUr: 'ماہر اعصاب' },
  { specializationId: 8, slug: 'ent-specialist', nameEn: 'ENT Specialist', nameUr: 'ماہر ناک کان گلا' },
  { specializationId: 9, slug: 'dentist', nameEn: 'Dentist', nameUr: 'ڈینٹسٹ' },
];

export interface StoredDoctorRecord {
  doctorId: string;
  applicationId: string;
  fullName: string;
  cnicEncrypted: Buffer;
  cnicHash: string;
  pmdcNumber: string;
  email: string;
  phoneE164: string;
  passwordHash: string;
  accountStatus: 'PENDING_VERIFICATION';
  applicationStatus: 'SUBMITTED';
  emailVerifiedAt: Date | null;
  documents: CreateDoctorApplicationInput['documents'];
  termsAcceptedAt: Date;
}

export class InMemoryDoctorRegistrationRepository implements DoctorRegistrationRepository {
  readonly specializations: SpecializationRecord[] = [...SEEDED_SPECIALIZATIONS];
  readonly doctors = new Map<string, StoredDoctorRecord>();
  readonly tokens = new Map<string, EmailVerifyTokenRecord>();
  readonly auditLogs: Array<{ action: string; entityId: string; actorId: string }> = [];
  readonly outboxEvents: Array<{ eventType: string; aggregateId: string }> = [];

  async listSpecializations(): Promise<SpecializationRecord[]> {
    return [...this.specializations];
  }

  async findSpecializationBySlug(slug: string): Promise<SpecializationRecord | null> {
    return this.specializations.find((s) => s.slug === slug) ?? null;
  }

  async checkDuplicates(input: {
    cnicHash?: string;
    pmdcNumber?: string;
    email?: string;
    phoneE164?: string;
  }): Promise<DuplicateDoctorFields> {
    let cnic = false;
    let pmdcNumber = false;
    let email = false;
    let phone = false;

    for (const doc of this.doctors.values()) {
      if (input.cnicHash && doc.cnicHash === input.cnicHash) cnic = true;
      if (input.pmdcNumber && doc.pmdcNumber === input.pmdcNumber) pmdcNumber = true;
      if (input.email && doc.email.toLowerCase() === input.email.toLowerCase()) email = true;
      if (input.phoneE164 && doc.phoneE164 === input.phoneE164) phone = true;
    }

    return { cnic, pmdcNumber, email, phone };
  }

  async createDoctorApplication(
    input: CreateDoctorApplicationInput,
  ): Promise<DoctorRegistrationResult> {
    const doctorId = randomUUID();
    const applicationId = randomUUID();
    this.doctors.set(doctorId, {
      doctorId,
      applicationId,
      fullName: input.fullName,
      cnicEncrypted: Buffer.from(input.cnicEncrypted),
      cnicHash: input.cnicHash,
      pmdcNumber: input.pmdcNumber,
      email: input.email.toLowerCase(),
      phoneE164: input.phoneE164,
      passwordHash: input.passwordHash,
      accountStatus: 'PENDING_VERIFICATION',
      applicationStatus: 'SUBMITTED',
      emailVerifiedAt: null,
      documents: input.documents,
      termsAcceptedAt: input.termsAcceptedAt,
    });
    this.tokens.set(input.emailVerifyTokenHash, {
      tokenId: randomUUID(),
      userId: doctorId,
      tokenHash: input.emailVerifyTokenHash,
      expiresAt: input.emailVerifyExpiresAt,
      usedAt: null,
    });
    this.auditLogs.push({
      action: 'DOCTOR_REGISTERED',
      entityId: applicationId,
      actorId: doctorId,
    });
    this.outboxEvents.push({
      eventType: 'DOCTOR_APPLICATION_SUBMITTED',
      aggregateId: applicationId,
    });
    return {
      doctorId,
      applicationId,
      accountStatus: 'PENDING_VERIFICATION',
      applicationStatus: 'SUBMITTED',
    };
  }

  async findEmailVerifyToken(tokenHash: string): Promise<EmailVerifyTokenRecord | null> {
    const token = this.tokens.get(tokenHash);
    return token ? { ...token } : null;
  }

  async markEmailVerified(tokenId: string, userId: string, now: Date): Promise<void> {
    for (const token of this.tokens.values()) {
      if (token.tokenId === tokenId) {
        token.usedAt = now;
      }
    }
    const doctor = this.doctors.get(userId);
    if (doctor) {
      doctor.emailVerifiedAt = now;
    }
  }
}
