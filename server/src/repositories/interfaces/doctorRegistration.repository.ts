export interface SpecializationRecord {
  specializationId: number;
  slug: string;
  nameEn: string;
  nameUr: string;
}

export type DoctorDocumentType = 'CNIC_FRONT' | 'CNIC_BACK' | 'PMDC_CERTIFICATE';

export interface CreateDoctorApplicationInput {
  fullName: string;
  cnicEncrypted: Buffer;
  cnicHash: string;
  pmdcNumber: string;
  dateOfBirth: Date;
  specializationId: number;
  yearsExperience: number;
  email: string;
  phoneE164: string;
  passwordHash: string;
  termsAcceptedAt: Date;
  emailVerifyTokenHash: string;
  emailVerifyExpiresAt: Date;
  documents: Array<{
    type: DoctorDocumentType;
    storageKey: string;
    mimeType: string;
    sizeBytes: number;
  }>;
  requestId?: string;
}

export interface DuplicateDoctorFields {
  cnic: boolean;
  pmdcNumber: boolean;
  email: boolean;
  phone: boolean;
}

export interface DoctorRegistrationResult {
  doctorId: string;
  applicationId: string;
  accountStatus: 'PENDING_VERIFICATION';
  applicationStatus: 'SUBMITTED';
}

export interface EmailVerifyTokenRecord {
  tokenId: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  usedAt: Date | null;
}

export interface DoctorRegistrationRepository {
  listSpecializations(): Promise<SpecializationRecord[]>;
  findSpecializationBySlug(slug: string): Promise<SpecializationRecord | null>;
  checkDuplicates(input: {
    cnicHash?: string;
    pmdcNumber?: string;
    email?: string;
    phoneE164?: string;
  }): Promise<DuplicateDoctorFields>;
  createDoctorApplication(input: CreateDoctorApplicationInput): Promise<DoctorRegistrationResult>;
  findEmailVerifyToken(tokenHash: string): Promise<EmailVerifyTokenRecord | null>;
  markEmailVerified(tokenId: string, userId: string, now: Date): Promise<void>;
}
