import { Router } from 'express';
import * as ticketCtrl from '../controllers/ticket.controller.js';
import * as auditCtrl from '../controllers/audit.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { auditQuery } from '../validators/ticket.validators.js';

const router = Router();

router.get('/stats', authenticate, ticketCtrl.stats);
router.get('/audit', authenticate, authorize('admin'), validate({ query: auditQuery }), auditCtrl.list);

export default router;
