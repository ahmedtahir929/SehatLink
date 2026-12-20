import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { DoctorRegistrationPage } from '../pages/DoctorRegistrationPage';

function renderDoctorReg() {
  return render(
    <MemoryRouter initialEntries={['/doctor/register']}>
      <DoctorRegistrationPage />
    </MemoryRouter>,
  );
}

describe('DoctorRegistrationPage (US-04)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(() => 'blob:mock-preview-url'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: vi.fn(),
    });
  });

  it('displays CNIC matching notice, 4-step progress indicator, and on-blur validation errors (AC-04.1–AC-04.5)', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          specializations: [
            { specializationId: 1, slug: 'pediatrician', nameEn: 'Pediatrician', nameUr: 'ماہر اطفال' },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    );

    const user = userEvent.setup();
    renderDoctorReg();

    expect(
      screen.getByText(/Your full name and date of birth must exactly match your CNIC/i),
    ).toBeInTheDocument();
    expect(screen.getByText('1. Personal')).toBeInTheDocument();
    expect(screen.getByText('4. Documents')).toBeInTheDocument();

    const cnicInput = screen.getByLabelText(/cnic number/i);
    await user.type(cnicInput, '35202-12345');
    await user.tab();

    expect(await screen.findByText('Enter a valid 13-digit CNIC number')).toBeInTheDocument();
  });

  it('completes all 4 steps including inline OTP and document upload, and displays masked CNIC confirmation (AC-04.8–AC-04.12)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/specializations')) {
        return new Response(
          JSON.stringify({
            specializations: [
              { specializationId: 1, slug: 'pediatrician', nameEn: 'Pediatrician', nameUr: 'ماہر اطفال' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/doctors/register/validate-step')) {
        return new Response(JSON.stringify({ valid: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/auth/otp/request')) {
        return new Response(
          JSON.stringify({
            otpId: '22222222-2222-4222-8222-222222222222',
            maskedPhone: '+92 3•• •••• 67',
            resendAfter: 30,
            expiresIn: 300,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/doctors/register/verify-phone')) {
        return new Response(
          JSON.stringify({
            phoneVerificationToken: 'proof-token',
            maskedPhone: '+92 3•• •••• 67',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/doctors/register')) {
        return new Response(
          JSON.stringify({
            applicationId: 'app-1234',
            status: 'PENDING_VERIFICATION',
            maskedCnic: 'XXXXX-XXXXXXX-1',
            message:
              'Application submitted. We will verify your CNIC and PMDC details within 3 working days',
          }),
          { status: 201, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const user = userEvent.setup();
    renderDoctorReg();

    // Step 1
    await user.type(screen.getByLabelText(/full name/i), 'Dr. Nida Karim');
    await user.type(screen.getByLabelText(/cnic number/i), '35202-1234567-1');
    await user.type(screen.getByLabelText(/date of birth/i), '1991-08-14');
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    // Step 2
    await user.type(await screen.findByLabelText(/pmdc registration number/i), 'PMDC-12345-P');
    await user.selectOptions(screen.getByLabelText(/specialization/i), 'pediatrician');
    await user.type(screen.getByLabelText(/years of experience/i), '8');
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    // Step 3
    await user.type(await screen.findByLabelText(/email address/i), 'nida.karim@example.com');
    await user.type(screen.getByLabelText(/mobile number/i), '03001234567');
    await user.click(screen.getByRole('button', { name: /send otp/i }));
    await user.type(await screen.findByLabelText(/enter 6-digit otp/i), '123456');
    await user.click(screen.getByRole('button', { name: /verify otp/i }));
    await screen.findByText('Verified');

    await user.type(screen.getByLabelText(/^password$/i), 'Strong#Pass99!');
    await user.type(screen.getByLabelText(/confirm password/i), 'Strong#Pass99!');
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    // Step 4
    const frontFile = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'front.jpg', {
      type: 'image/jpeg',
    });
    const backFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'back.png', {
      type: 'image/png',
    });
    await user.upload(await screen.findByLabelText(/cnic front image/i), frontFile);
    await user.upload(screen.getByLabelText(/cnic back image/i), backFile);
    await user.click(screen.getByLabelText(/i consent to sehatlink/i));
    await user.click(screen.getByRole('button', { name: /submit application/i }));

    await waitFor(() => {
      expect(screen.getByText('Pending Verification')).toBeInTheDocument();
    });
    expect(screen.getByText('XXXXX-XXXXXXX-1')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Application submitted\. We will verify your CNIC and PMDC details within 3 working days/i,
      ),
    ).toBeInTheDocument();
  });

  it('preserves entered fields except password when server returns DUPLICATE_FIELD and shows CAPTCHA when required (AC-04.11, AC-04.13)', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/specializations')) {
        return new Response(
          JSON.stringify({
            specializations: [
              { specializationId: 1, slug: 'pediatrician', nameEn: 'Pediatrician', nameUr: 'ماہر اطفال' },
            ],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/doctors/register/validate-step')) {
        return new Response(JSON.stringify({ valid: true }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.endsWith('/auth/otp/request')) {
        return new Response(
          JSON.stringify({
            otpId: '22222222-2222-4222-8222-222222222222',
            maskedPhone: '+92 3•• •••• 67',
            resendAfter: 30,
            expiresIn: 300,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/doctors/register/verify-phone')) {
        return new Response(
          JSON.stringify({
            phoneVerificationToken: 'proof-token',
            maskedPhone: '+92 3•• •••• 67',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/doctors/register')) {
        return new Response(
          JSON.stringify({
            error: {
              code: 'DUPLICATE_FIELD',
              message: 'This CNIC is already registered',
              fields: { cnic: 'This CNIC is already registered' },
              meta: { captchaRequired: true },
              requestId: 'req-1',
            },
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const user = userEvent.setup();
    renderDoctorReg();

    await user.type(screen.getByLabelText(/full name/i), 'Dr. Nida Karim');
    await user.type(screen.getByLabelText(/cnic number/i), '35202-1234567-1');
    await user.type(screen.getByLabelText(/date of birth/i), '1991-08-14');
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    await user.type(await screen.findByLabelText(/pmdc registration number/i), 'PMDC-12345-P');
    await user.selectOptions(screen.getByLabelText(/specialization/i), 'pediatrician');
    await user.type(screen.getByLabelText(/years of experience/i), '8');
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    await user.type(await screen.findByLabelText(/email address/i), 'nida.karim@example.com');
    await user.type(screen.getByLabelText(/mobile number/i), '03001234567');
    await user.click(screen.getByRole('button', { name: /send otp/i }));
    await user.type(await screen.findByLabelText(/enter 6-digit otp/i), '123456');
    await user.click(screen.getByRole('button', { name: /verify otp/i }));
    await screen.findByText('Verified');
    await user.type(screen.getByLabelText(/^password$/i), 'Strong#Pass99!');
    await user.type(screen.getByLabelText(/confirm password/i), 'Strong#Pass99!');
    await user.click(screen.getByRole('button', { name: /^next$/i }));

    const frontFile = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], 'front.jpg', {
      type: 'image/jpeg',
    });
    const backFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'back.png', {
      type: 'image/png',
    });
    await user.upload(await screen.findByLabelText(/cnic front image/i), frontFile);
    await user.upload(screen.getByLabelText(/cnic back image/i), backFile);
    await user.click(screen.getByLabelText(/i consent to sehatlink/i));
    await user.click(screen.getByRole('button', { name: /submit application/i }));

    expect(await screen.findByText('This CNIC is already registered')).toBeInTheDocument();
    expect(screen.getByTestId('captcha-section')).toBeInTheDocument();

    // Go back to Step 3: email preserved, passwords cleared!
    await user.click(screen.getByRole('button', { name: /^back$/i }));
    expect(screen.getByLabelText(/email address/i)).toHaveValue('nida.karim@example.com');
    expect(screen.getByLabelText(/^password$/i)).toHaveValue('');
    expect(screen.getByLabelText(/confirm password/i)).toHaveValue('');
  });
});
