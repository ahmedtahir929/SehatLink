import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { PatientLoginPage } from '../pages/PatientLoginPage';
import { PatientHomePage } from '../pages/PatientHomePage';

function renderLogin() {
  return render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<PatientLoginPage />} />
        <Route path="/home" element={<PatientHomePage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('PatientLoginPage (US-01)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders pre-filled +92 prefix and shows validation error on invalid phone (AC-01.2, AC-01.12)', async () => {
    const user = userEvent.setup();
    renderLogin();

    expect(screen.getByText('+92')).toBeInTheDocument();
    const input = screen.getByLabelText(/mobile number/i);
    await user.type(input, '12345');
    await user.click(screen.getByRole('button', { name: /send otp/i }));

    expect(await screen.findByText('Enter a valid Pakistani mobile number')).toBeInTheDocument();
  });

  it('handles OTP send, paste 6 digits, resend countdown, new patient name prompt, and navigates home (AC-01.1, AC-01.3, AC-01.7, AC-01.12)', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.endsWith('/auth/otp/request')) {
        return new Response(
          JSON.stringify({
            otpId: '11111111-1111-4111-8111-111111111111',
            maskedPhone: '+92 3•• •••• 67',
            resendAfter: 30,
            expiresIn: 300,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/auth/otp/verify')) {
        return new Response(
          JSON.stringify({
            user: {
              userId: 'u1',
              role: 'PATIENT',
              accountStatus: 'ACTIVE',
              fullName: null,
              patientCode: 'SL-1234567',
              maskedPhone: '+92 3•• •••• 67',
              phoneVerified: true,
              preferredLanguage: 'en',
            },
            isNew: true,
            requiresFullName: true,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      if (url.endsWith('/auth/patient/name')) {
        return new Response(
          JSON.stringify({
            user: {
              userId: 'u1',
              role: 'PATIENT',
              accountStatus: 'ACTIVE',
              fullName: 'Ayesha Khan',
              patientCode: 'SL-1234567',
              maskedPhone: '+92 3•• •••• 67',
              phoneVerified: true,
              preferredLanguage: 'en',
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      }
      return new Response('{}', { status: 404 });
    });

    const user = userEvent.setup();
    renderLogin();

    await user.type(screen.getByLabelText(/mobile number/i), '3001234567');
    await user.click(screen.getByRole('button', { name: /send otp/i }));

    expect(await screen.findByText('+92 3•• •••• 67')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /resend otp in 0:30/i })).toBeDisabled();

    // Paste full 6-digit OTP into first box
    const box1 = screen.getByLabelText('OTP digit 1');
    await user.click(box1);
    await user.paste('482913');
    expect(box1).toHaveValue('4');
    expect(screen.getByLabelText('OTP digit 6')).toHaveValue('3');

    await user.click(screen.getByRole('button', { name: /^verify$/i }));

    const nameInput = await screen.findByLabelText(/full name/i);
    await user.type(nameInput, 'Ayesha Khan');
    await user.click(screen.getByRole('button', { name: /continue/i }));

    await waitFor(() => {
      expect(screen.getByText(/Assalam-o-Alaikum, Ayesha Khan/i)).toBeInTheDocument();
    });
    expect(screen.getByText('SL-1234567')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
