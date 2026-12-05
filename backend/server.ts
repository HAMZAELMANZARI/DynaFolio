import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import type { Express, Request, Response } from 'express';
import {
  type AuthUser,
  ENV_ADMIN_EMAIL,
  logger,
  PORT,
  readTrustProxy,
  setAuthResolver,
  SUPABASE_URL,
} from './server-kernel.ts';
import { registerPublicRoutes } from './server/routes/publicPortfolio.ts';
import { registerContactRoutes } from './server/routes/contact.ts';
import { registerAuthRoutes } from './server/routes/auth.ts';
import { registerAccountSupportRoutes } from './server/routes/accountSupport.ts';
import { registerInvitationRoutes } from './server/routes/invitations.ts';
import { registerAdminUserRoutes } from './server/routes/adminUsers.ts';
import { registerAdminSupportRoutes } from './server/routes/adminSupport.ts';
import { registerAdminInfraRoutes } from './server/routes/adminInfra.ts';
import { registerAccountContentRoutes } from './server/routes/accountContent.ts';

export interface CreateAppOptions {
  resolveAuthUser?: (token: string) => Promise<AuthUser | null>;
}

export function createApp(options: CreateAppOptions = {}): Express {
  setAuthResolver(options.resolveAuthUser);
  const app = express();

  app.set('trust proxy', readTrustProxy());
  app.disable('x-powered-by');
  app.use((req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    const origin = req.headers.origin;
    const host = req.headers.host;
    if (origin && host) {
      try {
        const parsedOrigin = new URL(origin);
        if (parsedOrigin.host === host) {
          res.setHeader('Access-Control-Allow-Origin', origin);
          res.setHeader('Vary', 'Origin');
          res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
          res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
        }
      } catch {
        logger.debug('Rejected malformed Origin header', { origin });
      }
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.use(express.json({ limit: '64kb' }));

  registerPublicRoutes(app);
  registerContactRoutes(app);
  registerAuthRoutes(app);
  registerAccountSupportRoutes(app);
  registerInvitationRoutes(app);
  registerAdminUserRoutes(app);
  registerAdminSupportRoutes(app);
  registerAdminInfraRoutes(app);
  registerAccountContentRoutes(app);

  return app;
}

export async function startServer(): Promise<void> {
  const app = createApp();
  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      root: path.resolve(import.meta.dirname, '..', 'frontend'),
      configFile: path.resolve(import.meta.dirname, '..', 'frontend', 'vite.config.ts'),
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
        ws: { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, '..', 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    logger.info('Server listening', { port: PORT, supabaseUrl: SUPABASE_URL || null });
  });
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
if (invokedPath === fileURLToPath(import.meta.url)) {
  startServer().catch((err) => {
    logger.fromError('Failed to start server', err);
    process.exitCode = 1;
  });
}
