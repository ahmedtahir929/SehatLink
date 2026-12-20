import React from 'react';
import { Link, Route, Routes } from 'react-router-dom';

function WelcomePlaceholder(): React.ReactElement {
  return (
    <main className="app-shell">
      <section className="sl-card">
        <div className="sl-brand">
          <div className="sl-logo" aria-hidden="true">
            SL
          </div>
          <h1 className="sl-title">SehatLink</h1>
          <p className="sl-subtitle">Find a doctor. Skip the wait.</p>
        </div>
        <p className="sl-helper">
          Base architecture scaffold is ready. Feature branches implement US-01 and US-04.
        </p>
        <div className="sl-link-row">
          <Link className="sl-link" to="/login">
            Patient Login
          </Link>
          <Link className="sl-link" to="/doctor/register">
            Join as a Doctor
          </Link>
        </div>
      </section>
    </main>
  );
}

export function App(): React.ReactElement {
  return (
    <Routes>
      <Route path="/" element={<WelcomePlaceholder />} />
      <Route path="*" element={<WelcomePlaceholder />} />
    </Routes>
  );
}
