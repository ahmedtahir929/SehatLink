import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiClientError, apiRequest } from '../../shared/api/client';
import { Alert } from '../../shared/components/ui';
import { validatePakistaniPhone, validatePatientName } from '../../shared/validation/validators';
import { OtpInput } from '../components/OtpInput';

export interface PatientUser {
  userId: string;
  role: string;
  accountStatus: string;
  fullName: string | null;
  patientCode: string | null;
  maskedPhone: string | null;
  phoneVerified: boolean;
  preferredLanguage: string;
}

type Step = 'phone' | 'otp' | 'name';

interface RequestOtpResponse {
  otpId: string;
  maskedPhone: string;
  resendAfter: number;
  expiresIn: number;
}

interface VerifyOtpResponse {
  user: PatientUser;
  isNew: boolean;
  requiresFullName: boolean;
}

/**
 * Patient Sign-Up & Login with Phone Number (OTP) — US-01 (SDS Figure 41).
 * Strictly excludes teammate stories (US-02 Google Sign-In, US-05 Staff Login).
 */
export function PatientLoginPage(): React.ReactElement {
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneError, setPhoneError] = useState<string | undefined>();
  const [otpId, setOtpId] = useState('');
  const [maskedPhone, setMaskedPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpError, setOtpError] = useState<string | undefined>();
  const [fullName, setFullName] = useState('');
  const [nameError, setNameError] = useState<string | undefined>();
  const [globalError, setGlobalError] = useState<string | undefined>();
  const [resendTimer, setResendTimer] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (resendTimer <= 0) {
      return undefined;
    }
    const id = window.setInterval(() => {
      setResendTimer((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendTimer]);

  const sendOtp = async (): Promise<void> => {
    setGlobalError(undefined);
    setOtpError(undefined);
    const fullPhone = phoneInput.trim().startsWith('+') || phoneInput.trim().startsWith('0')
      ? phoneInput.trim()
      : `+92${phoneInput.trim()}`;

    const validationError = validatePakistaniPhone(fullPhone);
    if (validationError) {
      setPhoneError(validationError);
      return;
    }

    setPhoneError(undefined);
    setSubmitting(true);
    try {
      const res = await apiRequest<RequestOtpResponse>('/auth/otp/request', {
        method: 'POST',
        body: { phone: fullPhone, purpose: 'PATIENT_LOGIN' },
      });
      setOtpId(res.otpId);
      setMaskedPhone(res.maskedPhone);
      setOtpCode('');
      setResendTimer(res.resendAfter);
      setStep('otp');
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.fields?.['phone']) {
          setPhoneError(error.fields['phone']);
        } else {
          setGlobalError(error.message);
        }
      } else {
        setGlobalError('We could not send the code. Please try again');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handlePhoneSubmit = (e: React.FormEvent): void => {
    e.preventDefault();
    void sendOtp();
  };

  const handleOtpSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    setGlobalError(undefined);
    if (otpCode.length !== 6) {
      setOtpError('Enter the 6-digit numeric code');
      return;
    }
    setOtpError(undefined);
    setSubmitting(true);
    try {
      const res = await apiRequest<VerifyOtpResponse>('/auth/otp/verify', {
        method: 'POST',
        body: { otpId, code: otpCode },
      });
      if (res.requiresFullName) {
        setStep('name');
        return;
      }
      navigate('/home', { state: { user: res.user } });
    } catch (error) {
      if (error instanceof ApiClientError) {
        if (error.code === 'ACCOUNT_SUSPENDED') {
          setGlobalError(error.message);
        } else {
          setOtpError(error.message);
        }
      } else {
        setOtpError('Verification failed. Please try again');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleNameSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    const validationErr = validatePatientName(fullName);
    if (validationErr) {
      setNameError(validationErr);
      return;
    }
    setNameError(undefined);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: PatientUser }>('/auth/patient/name', {
        method: 'POST',
        body: { fullName: fullName.trim() },
      });
      navigate('/home', { state: { user: res.user } });
    } catch (error) {
      if (error instanceof ApiClientError) {
        setNameError(error.fields?.['fullName'] ?? error.message);
      } else {
        setNameError('Could not save your name. Please try again');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const formattedCountdown = `0:${resendTimer.toString().padStart(2, '0')}`;

  return (
    <main className="app-shell">
      <section className="sl-card" aria-label="Patient login">
        <div className="sl-brand">
          <div className="sl-logo" aria-hidden="true">
            SL
          </div>
          <h1 className="sl-title">SehatLink</h1>
          <p className="sl-subtitle">Find a doctor. Skip the wait.</p>
        </div>

        {globalError && <Alert variant="error">{globalError}</Alert>}

        {step === 'phone' && (
          <form onSubmit={handlePhoneSubmit} noValidate>
            <div className="sl-field">
              <label htmlFor="patient-phone" className="sl-label">
                Mobile number
              </label>
              <div className="sl-phone-row">
                <span className="sl-phone-prefix" aria-hidden="true">
                  +92
                </span>
                <input
                  id="patient-phone"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="300 0000000"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    if (phoneError) setPhoneError(undefined);
                  }}
                  aria-invalid={phoneError ? 'true' : 'false'}
                  aria-describedby={phoneError ? 'patient-phone-error' : undefined}
                  className={`sl-input ${phoneError ? 'sl-input-invalid' : ''}`}
                />
              </div>
              {phoneError && (
                <p id="patient-phone-error" className="sl-field-error" role="alert">
                  {phoneError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="sl-btn sl-btn-primary sl-btn-full"
              disabled={submitting}
            >
              {submitting ? 'Sending...' : 'Send OTP'}
            </button>

            <p className="sl-divider">or</p>

            {/* TODO(US-02 — Irtaza Naseer): Replace placeholder with Google Sign-In OAuth button */}
            <button
              type="button"
              className="sl-btn sl-btn-secondary sl-btn-full"
              disabled
              title="Planned in US-02 (Irtaza Naseer)"
            >
              Continue with Google (US-02 — Coming Soon)
            </button>

            <div className="sl-link-row">
              <span>
                Are you a doctor?{' '}
                <Link className="sl-link" to="/doctor/register">
                  Join as a Doctor
                </Link>
              </span>
            </div>
          </form>
        )}

        {step === 'otp' && (
          <form onSubmit={(e) => void handleOtpSubmit(e)} noValidate>
            <h2 className="sl-title" style={{ fontSize: '1.25rem', marginBottom: 6 }}>
              Verify number
            </h2>
            <p className="sl-helper" style={{ marginBottom: 16 }}>
              Sent to <strong>{maskedPhone}</strong>. The code is valid for 5 minutes.
            </p>

            <OtpInput
              value={otpCode}
              onChange={(val) => {
                setOtpCode(val);
                if (otpError) setOtpError(undefined);
              }}
              disabled={submitting}
              hasError={Boolean(otpError)}
            />

            {otpError && <Alert variant="error">{otpError}</Alert>}

            <button
              type="submit"
              className="sl-btn sl-btn-primary sl-btn-full"
              disabled={submitting}
            >
              {submitting ? 'Verifying...' : 'Verify'}
            </button>

            <button
              type="button"
              className="sl-btn sl-btn-secondary sl-btn-full"
              style={{ marginTop: 10 }}
              disabled={resendTimer > 0 || submitting}
              onClick={() => void sendOtp()}
            >
              {resendTimer > 0 ? `Resend OTP in ${formattedCountdown}` : 'Resend OTP'}
            </button>

            <div className="sl-link-row">
              <span>
                Wrong number?{' '}
                <button
                  type="button"
                  className="sl-link"
                  style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
                  onClick={() => {
                    setStep('phone');
                    setOtpError(undefined);
                    setGlobalError(undefined);
                  }}
                >
                  Change it
                </button>
              </span>
            </div>
          </form>
        )}

        {step === 'name' && (
          <form onSubmit={(e) => void handleNameSubmit(e)} noValidate>
            <h2 className="sl-title" style={{ fontSize: '1.25rem', marginBottom: 6 }}>
              Welcome to SehatLink
            </h2>
            <p className="sl-helper" style={{ marginBottom: 16 }}>
              Please tell us your full name to finish setting up your account.
            </p>

            <div className="sl-field">
              <label htmlFor="patient-fullname" className="sl-label">
                Full name
              </label>
              <input
                id="patient-fullname"
                type="text"
                autoComplete="name"
                placeholder="Ayesha Khan"
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  if (nameError) setNameError(undefined);
                }}
                aria-invalid={nameError ? 'true' : 'false'}
                className={`sl-input ${nameError ? 'sl-input-invalid' : ''}`}
              />
              {nameError && (
                <p className="sl-field-error" role="alert">
                  {nameError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="sl-btn sl-btn-primary sl-btn-full"
              disabled={submitting}
            >
              {submitting ? 'Saving...' : 'Continue'}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
