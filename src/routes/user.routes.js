import { Router } from 'express';
import * as ctrl from '../controllers/user.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import { createUserSchema, updateUserSchema, listUsersQuery, roleSchema } from '../validators/user.validators.js';

const router = Router();
router.use(authenticate);

// agents may list users (to pick an assignee); only admins manage users
router.get('/', authorize('admin', 'agent'), validate({ query: listUsersQuery }), ctrl.list);
router.post('/', authorize('admin'), validate({ body: createUserSchema }), ctrl.create);
router.get('/:id', authorize('admin', 'agent'), validate({ params: idParams }), ctrl.get);
router.patch('/:id', authorize('admin'), validate({ params: idParams, body: updateUserSchema }), ctrl.update);
router.patch('/:id/role', authorize('admin'), validate({ params: idParams, body: roleSchema }), ctrl.changeRole);
router.delete('/:id', authorize('admin'), validate({ params: idParams }), ctrl.remove);

export default router;
