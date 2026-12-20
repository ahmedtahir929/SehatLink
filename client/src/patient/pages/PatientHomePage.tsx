import React, { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiRequest } from '../../shared/api/client';
import { Alert } from '../../shared/components/ui';
import type { PatientUser } from './PatientLoginPage';

export function PatientHomePage(): React.ReactElement {
  const location = useLocation();
  const initialUser = (location.state as { user?: PatientUser } | null)?.user ?? null;
  const [user, setUser] = useState<PatientUser | null>(initialUser);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    if (user) {
      return;
    }
    apiRequest<{ user: PatientUser }>('/auth/me')
      .then((res) => setUser(res.user))
      .catch(() => setError('Please sign in to view your SehatLink home screen.'));
  }, [user]);

  return (
    <main className="app-shell">
      <section className="sl-card" aria-label="Patient home">
        <div className="sl-brand">
          <div className="sl-logo" aria-hidden="true">
            SL
          </div>
          <h1 className="sl-title">
            {user?.fullName ? `Assalam-o-Alaikum, ${user.fullName}` : 'Patient Home'}
          </h1>
          <p className="sl-subtitle">SehatLink Patient Account</p>
        </div>

        {error && (
          <>
            <Alert variant="error">{error}</Alert>
            <Link to="/login" className="sl-btn sl-btn-primary sl-btn-full">
              Go to Login
            </Link>
          </>
        )}

        {user && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 16 }}>
              <span className="sl-badge sl-badge-green">Active • Phone Verified</span>
              {user.patientCode && (
                <span className="sl-helper">
                  ID: <strong>{user.patientCode}</strong>
                </span>
              )}
            </div>
            <Alert variant="info">
              Phone number {user.maskedPhone} is verified. Doctor search, AI assistant, live queue,
              and escrow booking plug in during Sprints 3–5.
            </Alert>
            <div className="sl-link-row">
              <Link className="sl-link" to="/login">
                Back to Sign In
              </Link>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
