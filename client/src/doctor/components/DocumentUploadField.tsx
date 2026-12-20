import React, { useEffect, useMemo } from 'react';
import { validateDocumentFile } from '../../shared/validation/validators';

export interface DocumentUploadFieldProps {
  id: string;
  label: string;
  required?: boolean;
  file: File | null;
  error?: string;
  onChange: (file: File | null, error?: string) => void;
}

/**
 * Accepts JPG, PNG, or PDF up to 5 MB with preview & field-level error messages (AC-04.9).
 */
export function DocumentUploadField({
  id,
  label,
  required = false,
  file,
  error,
  onChange,
}: DocumentUploadFieldProps): React.ReactElement {
  const previewUrl = useMemo(() => {
    if (!file || !file.type.startsWith('image/') || typeof URL.createObjectURL !== 'function') {
      return null;
    }
    return URL.createObjectURL(file);
  }, [file]);

  useEffect(() => {
    if (!previewUrl) {
      return undefined;
    }
    return () => {
      URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>): void => {
    const selected = e.target.files?.[0] ?? null;
    if (!selected) {
      onChange(null, undefined);
      return;
    }
    const validationError = validateDocumentFile(selected);
    if (validationError) {
      onChange(null, validationError);
      return;
    }
    onChange(selected, undefined);
  };

  return (
    <div className="sl-field">
      <label htmlFor={id} className="sl-label">
        {label} {required ? '*' : '(optional)'}
      </label>
      <div className="sl-upload-box">
        <input
          id={id}
          type="file"
          accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
          onChange={handleFileSelect}
          aria-invalid={error ? 'true' : 'false'}
        />
        <p className="sl-helper" style={{ marginTop: 6 }}>
          JPG, PNG, or PDF up to 5 MB. Stored encrypted in private admin-only storage.
        </p>

        {file && (
          <div className="sl-upload-preview">
            {previewUrl ? (
              <img src={previewUrl} alt={`${label} preview`} className="sl-upload-thumb" />
            ) : (
              <span className="sl-badge sl-badge-green">
                {file.type === 'application/pdf' ? 'PDF' : 'Image'}
              </span>
            )}
            <span className="sl-helper">
              <strong>{file.name}</strong> ({Math.max(1, Math.round(file.size / 1024))} KB)
            </span>
          </div>
        )}
      </div>
      {error && (
        <p className="sl-field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
