import { Router } from 'express';
import { z } from 'zod';
import * as ctrl from '../controllers/tenant.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();
const updateTenantSchema = z
  .object({ name: z.string().trim().min(2).max(120).optional(), plan: z.enum(['free', 'pro', 'enterprise']).optional() })
  .refine((v) => Object.keys(v).length > 0, { message: 'Provide at least one field to update' });

// Tenants are created through POST /api/v1/auth/register (self-service sign-up).
router.get('/me', authenticate, ctrl.getMyTenant);
router.patch('/me', authenticate, authorize('admin'), validate({ body: updateTenantSchema }), ctrl.updateMyTenant);

export default router;
