import type { Express, Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import {
  supabaseServer,
  ensureStore,
  saveStore,
  saveUserStore,
  getPublicUserStoreBySlug,
  hasOwnerScopedContent,
  getOwnerBySlug,
  contactAttempts,
  getClientIp,
  checkRateLimit,
  recordAttempt,
} from '../../server-kernel.ts';
import type {
  ContactMessage,
} from '../../../shared/types.ts';

export function registerContactRoutes(app: Express): void {
  app.post('/api/messages', async (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const limit = checkRateLimit(contactAttempts, ip, 10);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      return res.status(429).json({ error: `Too many contact submissions. Please wait ${Math.ceil(limit.retryAfterSec / 60)} min.` });
    }
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const message = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
    const slug = typeof req.query.user === 'string' ? req.query.user.trim().toLowerCase() : '';
    if (name.length < 2 || name.length > 100) return res.status(400).json({ error: 'Please enter your full name (2–100 characters).' });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 160) return res.status(400).json({ error: 'Please enter a valid email address.' });
    if (message.length < 5 || message.length > 2000) return res.status(400).json({ error: 'Message must be between 5 and 2,000 characters.' });
    recordAttempt(contactAttempts, ip);
    const newMessage: ContactMessage = { id: `msg-${crypto.randomUUID().slice(0, 8)}`, name, email, message, read: false, createdAt: 'Just now' };
    if (slug && await hasOwnerScopedContent() && supabaseServer) {
      const owner = await getOwnerBySlug(slug);
      if (!owner) return res.status(404).json({ error: 'Portfolio not found.' });
      const { error } = await supabaseServer.from('messages').insert({ id: newMessage.id, owner_id: owner.userId, name, email, message, read: false, created_at_label: newMessage.createdAt });
      if (error) return res.status(500).json({ error: 'Unable to deliver your message.' });
      return res.status(201).json({ message: newMessage });
    }
    if (slug) {
      const found = await getPublicUserStoreBySlug(slug);
      if (!found) return res.status(404).json({ error: 'Portfolio not found.' });
      found.store.messages.unshift(newMessage);
      try {
        await saveUserStore(found.userId, found.store);
      } catch {
        return res.status(503).json({ error: 'Unable to deliver your message right now.' });
      }
      return res.status(201).json({ message: newMessage });
    }
    const store = await ensureStore();
    store.messages.unshift(newMessage);
    try {
      await saveStore(store);
    } catch {
      return res.status(503).json({ error: 'Unable to deliver your message right now.' });
    }
    res.status(201).json({ message: newMessage });
  });
}
