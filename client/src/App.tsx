import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { PatientLoginPage } from './patient/pages/PatientLoginPage';
import { PatientHomePage } from './patient/pages/PatientHomePage';
import { DoctorRegistrationPage } from './doctor/pages/DoctorRegistrationPage';

export function App(): React.ReactElement {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<PatientLoginPage />} />
      <Route path="/home" element={<PatientHomePage />} />
      <Route path="/doctor/register" element={<DoctorRegistrationPage />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}
