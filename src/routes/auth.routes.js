import { Router } from 'express';
import * as ctrl from '../controllers/auth.controller.js';
import { validate } from '../middleware/validate.js';
import { authenticate } from '../middleware/auth.js';
import { loginRateLimit } from '../services/rateLimit.service.js';
import { registerSchema, loginSchema, refreshSchema } from '../validators/auth.validators.js';

const router = Router();

router.post('/register', validate({ body: registerSchema }), ctrl.register);
router.post('/login', validate({ body: loginSchema }), loginRateLimit, ctrl.login);
router.post('/refresh', validate({ body: refreshSchema }), ctrl.refresh);
router.post('/logout', authenticate, validate({ body: refreshSchema }), ctrl.logout);
router.get('/me', authenticate, ctrl.me);
router.post('/socket-token', authenticate, ctrl.socketToken);

export default router;
