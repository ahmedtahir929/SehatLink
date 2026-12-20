import React, { useRef } from 'react';

export interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  hasError?: boolean;
}

const OTP_LENGTH = 6;

/**
 * Accessible 6-digit OTP input with numeric keypad, auto-advance,
 * backspace navigation, and full-code paste support (AC-01.12).
 */
export function OtpInput({
  value,
  onChange,
  disabled = false,
  hasError = false,
}: OtpInputProps): React.ReactElement {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: OTP_LENGTH }, (_, idx) => value[idx] ?? '');

  const focusBox = (index: number): void => {
    const target = inputRefs.current[index];
    if (target) {
      target.focus();
      target.select();
    }
  };

  const handleDigitChange = (index: number, raw: string): void => {
    const onlyDigits = raw.replace(/\D/g, '');
    if (onlyDigits.length > 1) {
      const merged = onlyDigits.slice(0, OTP_LENGTH);
      onChange(merged);
      focusBox(Math.min(merged.length, OTP_LENGTH - 1));
      return;
    }

    const next = [...digits];
    next[index] = onlyDigits;
    onChange(next.join('').slice(0, OTP_LENGTH));

    if (onlyDigits && index < OTP_LENGTH - 1) {
      focusBox(index + 1);
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      focusBox(index - 1);
    } else if (e.key === 'ArrowLeft' && index > 0) {
      focusBox(index - 1);
    } else if (e.key === 'ArrowRight' && index < OTP_LENGTH - 1) {
      focusBox(index + 1);
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>): void => {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, OTP_LENGTH);
    if (pasted) {
      e.preventDefault();
      onChange(pasted);
      focusBox(Math.min(pasted.length - 1, OTP_LENGTH - 1));
    }
  };

  return (
    <div className="sl-otp-grid" role="group" aria-label="6-digit verification code">
      {digits.map((digit, index) => (
        <input
          key={index}
          ref={(el) => {
            inputRefs.current[index] = el;
          }}
          type="text"
          inputMode="numeric"
          autoComplete={index === 0 ? 'one-time-code' : 'off'}
          maxLength={OTP_LENGTH}
          value={digit}
          disabled={disabled}
          aria-label={`OTP digit ${index + 1}`}
          aria-invalid={hasError ? 'true' : 'false'}
          className={`sl-otp-box ${hasError ? 'sl-input-invalid' : ''}`}
          onChange={(e) => handleDigitChange(index, e.target.value)}
          onKeyDown={(e) => handleKeyDown(index, e)}
          onPaste={handlePaste}
        />
      ))}
    </div>
  );
}
