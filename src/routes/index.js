import { Router } from 'express';
import authRoutes from './auth.routes.js';
import tenantRoutes from './tenant.routes.js';
import userRoutes from './user.routes.js';
import ticketRoutes from './ticket.routes.js';
import miscRoutes from './misc.routes.js';

export const apiV1 = Router();

apiV1.get('/', (_req, res) =>
  res.json({
    name: 'DeskFlow API',
    version: 'v1',
    resources: ['/plans', '/auth', '/tenants/me', '/users', '/tickets', '/tickets/:id/comments', '/stats', '/audit'],
  })
);
apiV1.use('/auth', authRoutes);
apiV1.use('/tenants', tenantRoutes);
apiV1.use('/users', userRoutes);
apiV1.use('/tickets', ticketRoutes);
apiV1.use('/', miscRoutes);
