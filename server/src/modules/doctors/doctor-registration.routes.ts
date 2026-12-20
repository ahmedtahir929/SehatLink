import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import multer from 'multer';
import { MAX_DOCUMENT_BYTES } from '../../core/validation';
import { DoctorRegistrationController } from './doctor-registration.controller';
import type { DoctorRegistrationService } from './doctor-registration.service';

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    void fn(req, res, next).catch(next);
  };
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_DOCUMENT_BYTES,
    files: 3,
    fields: 20,
  },
});

export function createDoctorRegistrationRouter(service: DoctorRegistrationService): Router {
  const router = Router();
  const controller = new DoctorRegistrationController(service);

  // US-04: Doctor Registration — Ahmed Tahir
  router.post('/register/validate-step', asyncHandler(controller.validateStep));
  router.post('/register/verify-phone', asyncHandler(controller.verifyPhone));
  router.post(
    '/register',
    upload.fields([
      { name: 'cnicFront', maxCount: 1 },
      { name: 'cnicBack', maxCount: 1 },
      { name: 'pmdcCertificate', maxCount: 1 },
    ]),
    asyncHandler(controller.register),
  );
  router.post('/email/verify', asyncHandler(controller.verifyEmail));

  // TODO(US-10 — Irtaza Naseer): GET/PUT /doctor/application
  // TODO(US-11 — Irtaza Naseer): GET/PATCH /doctor/profile, PUT /doctor/profile/photo
  // TODO(US-12 — Ahmed Tahir, Sprint 2): GET/PUT /doctor/schedule, POST /doctor/leaves
  // TODO(US-13 — Irtaza Naseer): GET/POST/PATCH/DELETE /doctor/updates

  return router;
}

export function createSpecializationsRouter(service: DoctorRegistrationService): Router {
  const router = Router();
  const controller = new DoctorRegistrationController(service);
  router.get('/', asyncHandler(controller.listSpecializations));
  return router;
}
