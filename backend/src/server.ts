import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config.js';
import { apiRoutes } from './routes/api.js';

export async function buildServer(opts: { logger?: boolean } = {}) {
  const app = Fastify({ logger: opts.logger ?? true, bodyLimit: 64 * 1024, trustProxy: true });
  await app.register(cors, {
    origin: (origin, cb) => {
      // allow same-origin / curl (no Origin header) and configured frontends (+ Lovable preview domains if listed)
      if (!origin || config.frontendOrigins.includes(origin)) return cb(null, true);
      cb(null, false);
    },
    methods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
  });
  await app.register(apiRoutes);
  app.get('/', async () => ({ service: 'WebSentinel backend', docs: 'See README.md', health: '/api/health' }));
  return app;
}
