import {
  comparePassword,
  computeCnicHash,
  decryptAes256Gcm,
  encryptAes256Gcm,
  hashPassword,
} from '../../src/core/crypto';
import {
  hasValidDocumentMagicBytes,
  maskCnic,
  validateCnic,
  validateDoctorDob,
  validateDoctorRegistration,
  validateUploadedFile,
  type DoctorRegistrationFormInput,
} from '../../src/core/validation';
import { AppError } from '../../src/core/errors';

const KEY_HEX = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
const NOW = new Date('2026-12-20T10:00:00.000Z');

function makeValidForm(
  overrides: Partial<DoctorRegistrationFormInput> = {},
): DoctorRegistrationFormInput {
  return {
    fullName: 'Dr. Nida Karim',
    cnic: '35202-1234567-1',
    dateOfBirth: '1991-08-14',
    pmdcNumber: 'PMDC-12345-P',
    specializationSlug: 'pediatrician',
    yearsExperience: 8,
    email: 'nida.karim@example.com',
    phone: '03001234567',
    password: 'Strong#Pass99!',
    confirmPassword: 'Strong#Pass99!',
    termsAccepted: true,
    ...overrides,
  };
}

describe('US-04 Unit Tests — Doctor Registration Validation & Crypto (SRS Table 21)', () => {
  describe('validateCnic(cnic)', () => {
    it.each([
      ['35202-1234567-1', '3520212345671'],
      ['3520212345671', '3520212345671'],
    ])('normalizes valid CNIC %s to 13 digits', (input, expected) => {
      expect(validateCnic(input)).toBe(expected);
    });

    it.each(['1234', '35202-123456-12', '35202-1234567-A', ''])(
      'rejects invalid CNIC %s with INVALID_CNIC',
      (input) => {
        expect(() => validateCnic(input)).toThrow(AppError);
        try {
          validateCnic(input);
        } catch (err) {
          expect((err as AppError).code).toBe('INVALID_CNIC');
          expect((err as AppError).message).toBe('Enter a valid 13-digit CNIC number');
        }
      },
    );

    it('masks CNIC as XXXXX-XXXXXXX-1 (AC-04.12)', () => {
      expect(maskCnic('3520212345671')).toBe('XXXXX-XXXXXXX-1');
    });
  });

  describe('validateDoctorDob(dobStr, now)', () => {
    it('accepts age >= 22 in the past', () => {
      const date = validateDoctorDob('1991-08-14', NOW);
      expect(date.getUTCFullYear()).toBe(1991);
    });

    it.each(['2006-12-20', '2026-12-25', '2020-02-30', 'not-a-date'])(
      'rejects invalid/underage DOB %s',
      (dob) => {
        expect(() => validateDoctorDob(dob, NOW)).toThrow(AppError);
      },
    );
  });

  describe('validateDoctorRegistration(form, now)', () => {
    it('passes for a valid complete form', () => {
      const validated = validateDoctorRegistration(makeValidForm(), NOW);
      expect(validated.cnicDigits).toBe('3520212345671');
      expect(validated.pmdcNumber).toBe('PMDC-12345-P');
      expect(validated.phoneE164).toBe('+923001234567');
    });

    it('rejects age 20 with field-specific DOB error', () => {
      expect(() =>
        validateDoctorRegistration(makeValidForm({ dateOfBirth: '2006-06-01' }), NOW),
      ).toThrow(expect.objectContaining({ fields: expect.objectContaining({ dateOfBirth: expect.any(String) }) }));
    });

    it('rejects name containing digits', () => {
      expect(() =>
        validateDoctorRegistration(makeValidForm({ fullName: 'Dr Nida 123' }), NOW),
      ).toThrow(expect.objectContaining({ fields: expect.objectContaining({ fullName: 'Enter your name exactly as on your CNIC' }) }));
    });

    it('rejects weak password, common password, and password containing email or name (AC-04.7)', () => {
      for (const badPwd of ['weak', 'Password@123', 'Nida#Pass99!', 'Nida.Karim#1!']) {
        expect(() =>
          validateDoctorRegistration(
            makeValidForm({ password: badPwd, confirmPassword: badPwd }),
            NOW,
          ),
        ).toThrow(expect.objectContaining({ fields: expect.objectContaining({ password: expect.any(String) }) }));
      }
    });

    it('rejects mismatched password confirmation', () => {
      expect(() =>
        validateDoctorRegistration(
          makeValidForm({ confirmPassword: 'Different#Password99!' }),
          NOW,
        ),
      ).toThrow(expect.objectContaining({ fields: expect.objectContaining({ confirmPassword: 'Passwords do not match' }) }));
    });
  });

  describe('hashPassword() / comparePassword() & AES-256-GCM CNIC crypto', () => {
    it('hashes password with bcrypt and verifies correctly (Table 21)', async () => {
      const hash = await hashPassword('Abc@12345', 6);
      expect(hash).not.toBe('Abc@12345');
      expect(hash.startsWith('$2')).toBe(true);
      expect(await comparePassword('Abc@12345', hash)).toBe(true);
      expect(await comparePassword('Wrong@12345', hash)).toBe(false);
    });

    it('encrypts CNIC with AES-256-GCM and produces deterministic HMAC hash for dedup (SEC-08)', () => {
      const encrypted1 = encryptAes256Gcm('3520212345671', KEY_HEX);
      const encrypted2 = encryptAes256Gcm('3520212345671', KEY_HEX);
      expect(encrypted1.equals(encrypted2)).toBe(false); // unique IV
      expect(encrypted1.toString('utf8')).not.toContain('3520212345671');
      expect(decryptAes256Gcm(encrypted1, KEY_HEX).toString('utf8')).toBe('3520212345671');
      expect(computeCnicHash('3520212345671', 'hmac-key')).toHaveLength(64);
      expect(computeCnicHash('3520212345671', 'hmac-key')).toBe(
        computeCnicHash('3520212345671', 'hmac-key'),
      );
    });
  });

  describe('validateUploadedFile() magic-byte inspection (AC-04.9)', () => {
    const validJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
    const validPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    const validPdf = Buffer.from('%PDF-1.7\n...');

    it('accepts genuine JPEG, PNG, and PDF files', () => {
      expect(hasValidDocumentMagicBytes(validJpeg, 'image/jpeg')).toBe(true);
      expect(hasValidDocumentMagicBytes(validPng, 'image/png')).toBe(true);
      expect(hasValidDocumentMagicBytes(validPdf, 'application/pdf')).toBe(true);
    });

    it('rejects spoofed extension containing plaintext disguised as JPEG', () => {
      const fake = Buffer.from('not really a jpeg image file');
      expect(() =>
        validateUploadedFile(
          { originalname: 'fake.jpg', mimetype: 'image/jpeg', size: fake.length, buffer: fake },
          { fieldName: 'cnicFront' },
        ),
      ).toThrow(expect.objectContaining({ code: 'UNREADABLE_FILE' }));
    });

    it('rejects files over 5 MB with FILE_TOO_LARGE', () => {
      expect(() =>
        validateUploadedFile(
          {
            originalname: 'huge.jpg',
            mimetype: 'image/jpeg',
            size: 6 * 1024 * 1024,
            buffer: validJpeg,
          },
          { fieldName: 'cnicFront' },
        ),
      ).toThrow(expect.objectContaining({ statusCode: 413, code: 'FILE_TOO_LARGE' }));
    });
  });
});
