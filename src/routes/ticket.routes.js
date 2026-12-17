import { Router } from 'express';
import * as ctrl from '../controllers/ticket.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { idParams } from '../validators/common.js';
import {
  createTicketSchema,
  updateTicketSchema,
  statusSchema,
  listTicketsQuery,
  createCommentSchema,
  listCommentsQuery,
} from '../validators/ticket.validators.js';

const router = Router();
router.use(authenticate);

// customers: create + read their own tickets, comment on them
// agents: everything on every ticket of the tenant except delete
// admins: everything
router.get('/', validate({ query: listTicketsQuery }), ctrl.list);
router.post('/', validate({ body: createTicketSchema }), ctrl.create);
router.get('/:id', validate({ params: idParams }), ctrl.get);
router.patch('/:id', authorize('admin', 'agent'), validate({ params: idParams, body: updateTicketSchema }), ctrl.update);
router.patch('/:id/status', authorize('admin', 'agent'), validate({ params: idParams, body: statusSchema }), ctrl.changeStatus);
router.delete('/:id', authorize('admin'), validate({ params: idParams }), ctrl.remove);

router.get('/:id/comments', validate({ params: idParams, query: listCommentsQuery }), ctrl.listComments);
router.post('/:id/comments', validate({ params: idParams, body: createCommentSchema }), ctrl.addComment);

export default router;
