import { Router } from 'express';
import * as ticketCtrl from '../controllers/ticket.controller.js';
import * as auditCtrl from '../controllers/audit.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { auditQuery } from '../validators/ticket.validators.js';
import { PLANS } from '../config/plans.js';

const router = Router();

// public: pricing plans (read by the Next.js pricing page with ISR)
router.get('/plans', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ data: PLANS });
});

router.get('/stats', authenticate, ticketCtrl.stats);
router.get('/audit', authenticate, authorize('admin'), validate({ query: auditQuery }), auditCtrl.list);

export default router;
