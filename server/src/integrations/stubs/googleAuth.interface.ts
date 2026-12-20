/**
 * TYPE-ONLY STUB — Assigned to Irtaza Naseer (`US-02` — Patient Continue with Google).
 * Branch: `feature/US-02-patient-continue-with-google`
 */
export interface VerifiedGoogleProfile {
  readonly googleSub: string;
  readonly email: string;
  readonly fullName: string;
  readonly emailVerified: true;
}

export interface GoogleIdTokenVerifier {
  verify(idToken: string): Promise<VerifiedGoogleProfile>;
}
