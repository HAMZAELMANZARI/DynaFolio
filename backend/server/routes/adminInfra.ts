import type { Express, Request, Response, NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import {
  AuthedRequest,
  SUPABASE_URL,
  supabaseServer,
  SCHEMA_SQL_PATH,
  ensureStorageBucketsIfPrivileged,
  syncOwnerSchemaDataToStorage,
  requireAuth,
  requireAdmin,
  getAdminOverview,
  getUserOverview,
  logger,
} from '../../server-kernel.ts';
import {
  buildStorageAssetUrl,
  PORTFOLIO_ASSETS_BUCKET,
} from '../../../shared/portfolioUtils.ts';

export function registerAdminInfraRoutes(app: Express): void {

  // Protected Admin Endpoints
  app.get('/api/admin/supabase-schema', requireAdmin, (_req: AuthedRequest, res: Response) => {
    try {
      const sql = fs.readFileSync(SCHEMA_SQL_PATH, 'utf8');
      res.json({ sql });
    } catch (err) {
      logger.warn('Schema file unavailable', { path: SCHEMA_SQL_PATH, error: err instanceof Error ? err.message : String(err) });
      res.status(404).json({ error: 'Schema file not found.' });
    }
  });

  app.post('/api/admin/storage/sync', requireAdmin, async (req: AuthedRequest, res: Response) => {
    try {
      const result = await syncOwnerSchemaDataToStorage(req.authUser!);
      res.json(result);
    } catch (err) {
      logger.fromError('Storage sync failed', err);
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to sync schema data to Supabase Storage.',
      });
    }
  });

  app.post(
    '/api/account/storage/upload',
    express.json({ limit: '6mb' }),
    requireAuth,
    async (req: AuthedRequest, res: Response) => {
      if (!supabaseServer || !SUPABASE_URL) {
        res.status(400).json({ error: 'Supabase Storage is not configured.' });
        return;
      }
      const mimeType = typeof req.body?.mimeType === 'string' ? req.body.mimeType.trim() : '';
      const rawName = typeof req.body?.filename === 'string' ? req.body.filename.trim() : 'image.jpg';
      const dataBase64 = typeof req.body?.dataBase64 === 'string' ? req.body.dataBase64.trim() : '';

      const allowedMimes: Record<string, string> = {
        'image/jpeg': '.jpg',
        'image/png': '.png',
        'image/webp': '.webp',
      };
      const ext = allowedMimes[mimeType];
      if (!ext) {
        res.status(400).json({ error: 'Only JPEG, PNG, and WebP images are supported.' });
        return;
      }

      const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0 || buffer.length > 4 * 1024 * 1024) {
        res.status(400).json({ error: 'Image size must be under 4 MB.' });
        return;
      }

      const safeStem = path
        .basename(rawName, path.extname(rawName))
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, '-')
        .slice(0, 40) || 'asset';
      const owner = (req.authUser?.id || 'anon').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
      const objectPath = `uploads/${owner}/${safeStem}-${crypto.randomUUID().slice(0, 8)}${ext}`;

      try {
        await ensureStorageBucketsIfPrivileged();
        const { error } = await supabaseServer.storage
          .from(PORTFOLIO_ASSETS_BUCKET)
          .upload(objectPath, buffer, { contentType: mimeType, upsert: true });
        if (error) {
          res.status(403).json({
            error: `Storage upload failed: ${error.message}. Ensure SUPABASE_SERVICE_ROLE_KEY or SUPABASE_SECRET_KEY is configured.`,
          });
          return;
        }
        res.status(201).json({
          path: `${PORTFOLIO_ASSETS_BUCKET}/${objectPath}`,
          publicUrl: buildStorageAssetUrl(SUPABASE_URL, PORTFOLIO_ASSETS_BUCKET, objectPath),
        });
      } catch (err) {
        logger.fromError('Storage upload failed', err, { objectPath });
        res.status(500).json({
          error: err instanceof Error ? err.message : 'Unable to upload image to Supabase Storage.',
        });
      }
    },
  );

  app.get('/api/admin/overview', requireAdmin, async (_req: AuthedRequest, res: Response) => {
    const overview = await getAdminOverview();
    res.json(overview);
  });

  app.get('/api/account/dashboard', requireAuth, async (req: AuthedRequest, res: Response) => {
    const user = req.authUser!;
    res.json(await getUserOverview(user));
  });
}
