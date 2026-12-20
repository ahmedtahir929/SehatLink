import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ApiClientError, apiRequest } from '../../shared/api/client';
import { Alert, ProgressStepper } from '../../shared/components/ui';
import {
  validateCnicInput,
  validateDoctorDobInput,
  validateDoctorName,
  validateEmailInput,
  validatePakistaniPhone,
  validatePasswordInput,
  validatePmdcInput,
} from '../../shared/validation/validators';
import { DocumentUploadField } from '../components/DocumentUploadField';

interface SpecializationOption {
  specializationId: number;
  slug: string;
  nameEn: string;
  nameUr: string;
}

interface RegistrationSuccess {
  applicationId: string;
  status: string;
  maskedCnic: string;
  message: string;
}

const STEPS = ['Personal', 'Professional', 'Contact and security', 'Documents'];

const FALLBACK_SPECIALIZATIONS: SpecializationOption[] = [
  { specializationId: 1, slug: 'general-physician', nameEn: 'General Physician', nameUr: 'جنرل فزیشن' },
  { specializationId: 2, slug: 'pediatrician', nameEn: 'Pediatrician', nameUr: 'ماہر اطفال' },
  { specializationId: 3, slug: 'cardiologist', nameEn: 'Cardiologist', nameUr: 'ماہر قلب' },
  { specializationId: 4, slug: 'dermatologist', nameEn: 'Dermatologist', nameUr: 'ماہر جلد' },
];

/**
 * 4-step Doctor Registration — US-04 (SDS Figure 47).
 * Covers AC-04.1 through AC-04.14.
 */
export function DoctorRegistrationPage(): React.ReactElement {
  const [step, setStep] = useState(1);
  const [specializations, setSpecializations] =
    useState<SpecializationOption[]>(FALLBACK_SPECIALIZATIONS);

  // Step 1: Personal
  const [fullName, setFullName] = useState('');
  const [cnic, setCnic] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');

  // Step 2: Professional
  const [pmdcNumber, setPmdcNumber] = useState('');
  const [specializationSlug, setSpecializationSlug] = useState('');
  const [yearsExperience, setYearsExperience] = useState('');

  // Step 3: Contact & Security
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [otpId, setOtpId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [phoneVerificationToken, setPhoneVerificationToken] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Step 4: Documents, consent & CAPTCHA
  const [cnicFront, setCnicFront] = useState<File | null>(null);
  const [cnicBack, setCnicBack] = useState<File | null>(null);
  const [pmdcCertificate, setPmdcCertificate] = useState<File | null>(null);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [captchaRequired, setCaptchaRequired] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [globalError, setGlobalError] = useState<string | undefined>();
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState<RegistrationSuccess | null>(null);

  useEffect(() => {
    apiRequest<{ specializations: SpecializationOption[] }>('/specializations')
      .then((res) => {
        if (res.specializations.length > 0) {
          setSpecializations(res.specializations);
        }
      })
      .catch(() => {
        // Fallback list remains usable if catalogue request fails temporarily.
      });
  }, []);

  const setFieldError = (field: string, msg: string | undefined): void => {
    setErrors((prev) => {
      const next = { ...prev };
      if (msg) {
        next[field] = msg;
      } else {
        delete next[field];
      }
      return next;
    });
  };

  const handleSendPhoneOtp = async (): Promise<void> => {
    setGlobalError(undefined);
    const phoneErr = validatePakistaniPhone(phone);
    if (phoneErr) {
      setFieldError('phone', phoneErr);
      return;
    }
    setFieldError('phone', undefined);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ otpId: string; maskedPhone: string }>('/auth/otp/request', {
        method: 'POST',
        body: { phone, purpose: 'DOCTOR_REGISTER' },
      });
      setOtpId(res.otpId);
      setMaskedPhone(res.maskedPhone);
      setOtpSent(true);
    } catch (error) {
      setFieldError('phone', error instanceof ApiClientError ? error.message : 'Could not send OTP');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPhoneOtp = async (): Promise<void> => {
    setGlobalError(undefined);
    if (!/^\d{6}$/.test(otpCode)) {
      setFieldError('otpCode', 'Enter the 6-digit numeric code');
      return;
    }
    setFieldError('otpCode', undefined);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ phoneVerificationToken: string; maskedPhone: string }>(
        '/doctors/register/verify-phone',
        {
          method: 'POST',
          body: { otpId, code: otpCode },
        },
      );
      setPhoneVerificationToken(res.phoneVerificationToken);
      setMaskedPhone(res.maskedPhone);
      setFieldError('phone', undefined);
    } catch (error) {
      setFieldError(
        'otpCode',
        error instanceof ApiClientError ? error.message : 'Code verification failed',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleNextStep = async (): Promise<void> => {
    setGlobalError(undefined);
    const localErrors: Record<string, string> = {};
    let payload: Record<string, unknown> = {};

    if (step === 1) {
      const nameErr = validateDoctorName(fullName);
      const cnicErr = validateCnicInput(cnic);
      const dobErr = validateDoctorDobInput(dateOfBirth);
      if (nameErr) localErrors['fullName'] = nameErr;
      if (cnicErr) localErrors['cnic'] = cnicErr;
      if (dobErr) localErrors['dateOfBirth'] = dobErr;
      payload = { fullName, cnic, dateOfBirth };
    } else if (step === 2) {
      const pmdcErr = validatePmdcInput(pmdcNumber);
      if (pmdcErr) localErrors['pmdcNumber'] = pmdcErr;
      if (!specializationSlug) localErrors['specializationSlug'] = 'Select a specialization';
      const yearsNum = Number(yearsExperience);
      if (yearsExperience.trim() === '' || !Number.isInteger(yearsNum) || yearsNum < 0 || yearsNum > 65) {
        localErrors['yearsExperience'] = 'Enter years of experience between 0 and 65';
      }
      payload = { pmdcNumber, specializationSlug, yearsExperience: yearsNum };
    } else if (step === 3) {
      const emailErr = validateEmailInput(email);
      const phoneErr = validatePakistaniPhone(phone);
      const pwdErr = validatePasswordInput(password, { email, fullName });
      if (emailErr) localErrors['email'] = emailErr;
      if (phoneErr) localErrors['phone'] = phoneErr;
      if (!phoneVerificationToken) {
        localErrors['phone'] = 'Verify your mobile number by OTP before continuing';
      }
      if (pwdErr) localErrors['password'] = pwdErr;
      if (password !== confirmPassword) localErrors['confirmPassword'] = 'Passwords do not match';
      payload = { fullName, email, phone, password, confirmPassword };
    }

    if (Object.keys(localErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...localErrors }));
      return;
    }

    setSubmitting(true);
    try {
      await apiRequest<{ valid: true }>('/doctors/register/validate-step', {
        method: 'POST',
        body: { step, data: payload },
      });
      setErrors({});
      setStep((prev) => prev + 1);
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.fields) {
          setErrors(error.fields);
        }
        setGlobalError(error.message);
      } else {
        setGlobalError('Could not validate this step. Please try again');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setGlobalError(undefined);

    const localErrors: Record<string, string> = {};
    if (!cnicFront) localErrors['cnicFront'] = 'CNIC front image is required';
    if (!cnicBack) localErrors['cnicBack'] = 'CNIC back image is required';
    if (!termsAccepted) localErrors['termsAccepted'] = 'You must accept the terms and privacy policy';
    if (captchaRequired && !captchaToken.trim()) {
      localErrors['captchaToken'] = 'Please complete the bot protection verification';
    }
    if (Object.keys(localErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...localErrors }));
      return;
    }

    const formData = new FormData();
    formData.append('fullName', fullName);
    formData.append('cnic', cnic);
    formData.append('dateOfBirth', dateOfBirth);
    formData.append('pmdcNumber', pmdcNumber);
    formData.append('specializationSlug', specializationSlug);
    formData.append('yearsExperience', yearsExperience);
    formData.append('email', email);
    formData.append('phone', phone);
    formData.append('phoneVerificationToken', phoneVerificationToken);
    formData.append('password', password);
    formData.append('confirmPassword', confirmPassword);
    formData.append('termsAccepted', String(termsAccepted));
    if (captchaToken) formData.append('captchaToken', captchaToken);
    if (cnicFront) formData.append('cnicFront', cnicFront);
    if (cnicBack) formData.append('cnicBack', cnicBack);
    if (pmdcCertificate) formData.append('pmdcCertificate', pmdcCertificate);

    setSubmitting(true);
    try {
      const res = await apiRequest<RegistrationSuccess>('/doctors/register', {
        method: 'POST',
        body: formData,
        isFormData: true,
      });
      setSuccess(res);
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.meta?.['captchaRequired'] === true) {
          setCaptchaRequired(true);
        }
        if (error.code === 'DUPLICATE_FIELD') {
          // AC-04.11: keep all entered data EXCEPT password & confirmPassword
          setPassword('');
          setConfirmPassword('');
        }
        if (error.fields) {
          setErrors(error.fields);
        }
        setGlobalError(error.message);
      } else {
        setGlobalError('Could not submit application. Please try again');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <main className="app-shell">
        <section className="sl-card sl-card-wide" aria-label="Application submitted">
          <div className="sl-brand">
            <div className="sl-logo" aria-hidden="true">
              SL
            </div>
            <h1 className="sl-title">Application Submitted</h1>
            <span className="sl-badge sl-badge-amber">Pending Verification</span>
          </div>
          <Alert variant="success">{success.message}</Alert>
          <p className="sl-helper" style={{ marginBottom: 8 }}>
            Application ID: <strong>{success.applicationId}</strong>
          </p>
          <p className="sl-helper" style={{ marginBottom: 16 }}>
            CNIC (masked): <strong>{success.maskedCnic}</strong>
          </p>
          <p className="sl-helper" style={{ marginBottom: 20 }}>
            We sent a 24-hour verification link to <strong>{email}</strong>. Your profile remains
            hidden from search until an administrator verifies your CNIC and PMDC details.
          </p>
          <Link to="/login" className="sl-btn sl-btn-primary">
            Back to SehatLink Login
          </Link>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <section className="sl-card sl-card-wide" aria-label="Doctor registration">
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
          }}
        >
          <strong style={{ color: 'var(--color-teal)', fontSize: '1.125rem' }}>SehatLink</strong>
          <span className="sl-helper">
            Already registered?{' '}
            <Link to="/login" className="sl-link">
              Log in
            </Link>
          </span>
        </div>

        <h1 className="sl-title" style={{ marginBottom: 16 }}>
          Join as a Doctor
        </h1>

        <ProgressStepper steps={STEPS} currentStep={step} />

        {globalError && <Alert variant="error">{globalError}</Alert>}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate>
          {step === 1 && (
            <>
              <Alert variant="warning">
                Your full name and date of birth must exactly match your CNIC. Details that do not
                match will be rejected during verification.
              </Alert>

              <div className="sl-field">
                <label htmlFor="doc-fullname" className="sl-label">
                  Full name
                </label>
                <input
                  id="doc-fullname"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  onBlur={() => setFieldError('fullName', validateDoctorName(fullName))}
                  aria-invalid={errors['fullName'] ? 'true' : 'false'}
                  className={`sl-input ${errors['fullName'] ? 'sl-input-invalid' : ''}`}
                />
                {errors['fullName'] && (
                  <p className="sl-field-error" role="alert">
                    {errors['fullName']}
                  </p>
                )}
              </div>

              <div className="sl-grid-2">
                <div className="sl-field">
                  <label htmlFor="doc-cnic" className="sl-label">
                    CNIC number
                  </label>
                  <input
                    id="doc-cnic"
                    type="text"
                    placeholder="35202-1234567-1"
                    value={cnic}
                    onChange={(e) => setCnic(e.target.value)}
                    onBlur={() => setFieldError('cnic', validateCnicInput(cnic))}
                    aria-invalid={errors['cnic'] ? 'true' : 'false'}
                    className={`sl-input ${errors['cnic'] ? 'sl-input-invalid' : ''}`}
                  />
                  {errors['cnic'] && (
                    <p className="sl-field-error" role="alert">
                      {errors['cnic']}
                    </p>
                  )}
                </div>

                <div className="sl-field">
                  <label htmlFor="doc-dob" className="sl-label">
                    Date of birth
                  </label>
                  <input
                    id="doc-dob"
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    onBlur={() => setFieldError('dateOfBirth', validateDoctorDobInput(dateOfBirth))}
                    aria-invalid={errors['dateOfBirth'] ? 'true' : 'false'}
                    className={`sl-input ${errors['dateOfBirth'] ? 'sl-input-invalid' : ''}`}
                  />
                  {errors['dateOfBirth'] && (
                    <p className="sl-field-error" role="alert">
                      {errors['dateOfBirth']}
                    </p>
                  )}
                </div>
              </div>
            </>
          )}

          {step === 2 && (
            <>
              <div className="sl-field">
                <label htmlFor="doc-pmdc" className="sl-label">
                  PMDC registration number
                </label>
                <input
                  id="doc-pmdc"
                  type="text"
                  placeholder="PMDC-12345-P"
                  value={pmdcNumber}
                  onChange={(e) => setPmdcNumber(e.target.value)}
                  onBlur={() => setFieldError('pmdcNumber', validatePmdcInput(pmdcNumber))}
                  aria-invalid={errors['pmdcNumber'] ? 'true' : 'false'}
                  className={`sl-input ${errors['pmdcNumber'] ? 'sl-input-invalid' : ''}`}
                />
                {errors['pmdcNumber'] && (
                  <p className="sl-field-error" role="alert">
                    {errors['pmdcNumber']}
                  </p>
                )}
              </div>

              <div className="sl-grid-2">
                <div className="sl-field">
                  <label htmlFor="doc-specialization" className="sl-label">
                    Specialization
                  </label>
                  <select
                    id="doc-specialization"
                    value={specializationSlug}
                    onChange={(e) => {
                      setSpecializationSlug(e.target.value);
                      setFieldError('specializationSlug', undefined);
                    }}
                    className={`sl-select ${errors['specializationSlug'] ? 'sl-input-invalid' : ''}`}
                  >
                    <option value="">Select specialization</option>
                    {specializations.map((spec) => (
                      <option key={spec.slug} value={spec.slug}>
                        {spec.nameEn}
                      </option>
                    ))}
                  </select>
                  {errors['specializationSlug'] && (
                    <p className="sl-field-error" role="alert">
                      {errors['specializationSlug']}
                    </p>
                  )}
                </div>

                <div className="sl-field">
                  <label htmlFor="doc-experience" className="sl-label">
                    Years of experience
                  </label>
                  <input
                    id="doc-experience"
                    type="number"
                    min={0}
                    max={65}
                    value={yearsExperience}
                    onChange={(e) => {
                      setYearsExperience(e.target.value);
                      setFieldError('yearsExperience', undefined);
                    }}
                    className={`sl-input ${errors['yearsExperience'] ? 'sl-input-invalid' : ''}`}
                  />
                  {errors['yearsExperience'] && (
                    <p className="sl-field-error" role="alert">
                      {errors['yearsExperience']}
                    </p>
                  )}
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <div className="sl-field">
                <label htmlFor="doc-email" className="sl-label">
                  Email address
                </label>
                <input
                  id="doc-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setFieldError('email', validateEmailInput(email))}
                  className={`sl-input ${errors['email'] ? 'sl-input-invalid' : ''}`}
                />
                {errors['email'] && (
                  <p className="sl-field-error" role="alert">
                    {errors['email']}
                  </p>
                )}
              </div>

              <div className="sl-field">
                <label htmlFor="doc-phone" className="sl-label">
                  Mobile number (OTP verified)
                </label>
                <div className="sl-phone-row">
                  <input
                    id="doc-phone"
                    type="tel"
                    placeholder="0300-1234567"
                    value={phone}
                    disabled={Boolean(phoneVerificationToken)}
                    onChange={(e) => setPhone(e.target.value)}
                    onBlur={() => setFieldError('phone', validatePakistaniPhone(phone))}
                    className={`sl-input ${errors['phone'] ? 'sl-input-invalid' : ''}`}
                  />
                  {!phoneVerificationToken ? (
                    <button
                      type="button"
                      className="sl-btn sl-btn-secondary"
                      disabled={submitting}
                      onClick={() => void handleSendPhoneOtp()}
                    >
                      Send OTP
                    </button>
                  ) : (
                    <span className="sl-badge sl-badge-green" style={{ alignSelf: 'center' }}>
                      Verified
                    </span>
                  )}
                </div>
                {errors['phone'] && (
                  <p className="sl-field-error" role="alert">
                    {errors['phone']}
                  </p>
                )}
              </div>

              {otpSent && !phoneVerificationToken && (
                <div className="sl-field">
                  <label htmlFor="doc-otp" className="sl-label">
                    Enter 6-digit OTP sent to {maskedPhone}
                  </label>
                  <div className="sl-phone-row">
                    <input
                      id="doc-otp"
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                      className={`sl-input ${errors['otpCode'] ? 'sl-input-invalid' : ''}`}
                    />
                    <button
                      type="button"
                      className="sl-btn sl-btn-primary"
                      disabled={submitting}
                      onClick={() => void handleVerifyPhoneOtp()}
                    >
                      Verify OTP
                    </button>
                  </div>
                  {errors['otpCode'] && (
                    <p className="sl-field-error" role="alert">
                      {errors['otpCode']}
                    </p>
                  )}
                </div>
              )}

              <div className="sl-grid-2">
                <div className="sl-field">
                  <label htmlFor="doc-password" className="sl-label">
                    Password
                  </label>
                  <div className="sl-password-row">
                    <input
                      id="doc-password"
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      onBlur={() =>
                        setFieldError('password', validatePasswordInput(password, { email, fullName }))
                      }
                      className={`sl-input ${errors['password'] ? 'sl-input-invalid' : ''}`}
                    />
                    <button
                      type="button"
                      className="sl-btn sl-btn-secondary"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? 'Hide' : 'Show'}
                    </button>
                  </div>
                  {errors['password'] && (
                    <p className="sl-field-error" role="alert">
                      {errors['password']}
                    </p>
                  )}
                </div>

                <div className="sl-field">
                  <label htmlFor="doc-confirm-password" className="sl-label">
                    Confirm password
                  </label>
                  <input
                    id="doc-confirm-password"
                    type={showPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    onBlur={() =>
                      setFieldError(
                        'confirmPassword',
                        password !== confirmPassword ? 'Passwords do not match' : undefined,
                      )
                    }
                    className={`sl-input ${errors['confirmPassword'] ? 'sl-input-invalid' : ''}`}
                  />
                  {errors['confirmPassword'] && (
                    <p className="sl-field-error" role="alert">
                      {errors['confirmPassword']}
                    </p>
                  )}
                </div>
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <DocumentUploadField
                id="doc-cnic-front"
                label="CNIC front image"
                required
                file={cnicFront}
                error={errors['cnicFront']}
                onChange={(f, err) => {
                  setCnicFront(f);
                  setFieldError('cnicFront', err);
                }}
              />
              <DocumentUploadField
                id="doc-cnic-back"
                label="CNIC back image"
                required
                file={cnicBack}
                error={errors['cnicBack']}
                onChange={(f, err) => {
                  setCnicBack(f);
                  setFieldError('cnicBack', err);
                }}
              />
              <DocumentUploadField
                id="doc-pmdc-cert"
                label="PMDC certificate"
                file={pmdcCertificate}
                error={errors['pmdcCertificate']}
                onChange={(f, err) => {
                  setPmdcCertificate(f);
                  setFieldError('pmdcCertificate', err);
                }}
              />

              {captchaRequired && (
                <div className="sl-field" data-testid="captcha-section">
                  <Alert variant="warning">
                    Bot protection required after multiple failed attempts.
                  </Alert>
                  <label htmlFor="doc-captcha" className="sl-label">
                    Verification token (CAPTCHA)
                  </label>
                  <input
                    id="doc-captcha"
                    type="text"
                    placeholder="Enter verification challenge token"
                    value={captchaToken}
                    onChange={(e) => {
                      setCaptchaToken(e.target.value);
                      setFieldError('captchaToken', undefined);
                    }}
                    className={`sl-input ${errors['captchaToken'] ? 'sl-input-invalid' : ''}`}
                  />
                  {errors['captchaToken'] && (
                    <p className="sl-field-error" role="alert">
                      {errors['captchaToken']}
                    </p>
                  )}
                </div>
              )}

              <div className="sl-checkbox-row">
                <input
                  id="doc-terms"
                  type="checkbox"
                  checked={termsAccepted}
                  onChange={(e) => {
                    setTermsAccepted(e.target.checked);
                    setFieldError('termsAccepted', undefined);
                  }}
                />
                <label htmlFor="doc-terms" className="sl-helper" style={{ color: 'var(--color-ink)' }}>
                  I consent to SehatLink&apos;s Terms of Service and Privacy Policy, and confirm my
                  CNIC and PMDC details are accurate.
                </label>
              </div>
              {errors['termsAccepted'] && (
                <p className="sl-field-error" role="alert">
                  {errors['termsAccepted']}
                </p>
              )}
            </>
          )}

          <div className="sl-actions-row">
            {step > 1 ? (
              <button
                type="button"
                className="sl-btn sl-btn-secondary"
                disabled={submitting}
                onClick={() => {
                  setGlobalError(undefined);
                  setStep((prev) => prev - 1);
                }}
              >
                Back
              </button>
            ) : (
              <span />
            )}

            {step < 4 ? (
              <button
                type="button"
                className="sl-btn sl-btn-primary"
                disabled={submitting}
                onClick={() => void handleNextStep()}
              >
                {submitting ? 'Checking...' : 'Next'}
              </button>
            ) : (
              <button type="submit" className="sl-btn sl-btn-primary" disabled={submitting}>
                {submitting ? 'Submitting...' : 'Submit application'}
              </button>
            )}
          </div>
        </form>
      </section>
    </main>
  );
}
