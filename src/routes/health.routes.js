import { Router } from 'express';
import * as ctrl from '../controllers/health.controller.js';

const router = Router();
router.get('/live', ctrl.live);
router.get('/ready', ctrl.ready);
export default router;
