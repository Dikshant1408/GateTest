import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';

export interface DbUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  photoUrl: string | null;
  role: string;
}

export interface AuthRequest extends Request {
  firebaseUser?: DecodedIdToken;
  dbUser?: DbUser;
}

const DEFAULT_ADMIN_EMAILS = new Set(['14dikshantrajputrj@gmail.com']);

function isConfiguredAdmin(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (DEFAULT_ADMIN_EMAILS.has(normalized)) return true;
  const extra = process.env['ADMIN_EMAILS'] ?? '';
  if (!extra) return false;
  return extra
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean)
    .includes(normalized);
}

export async function upsertUserFromToken(decoded: DecodedIdToken): Promise<DbUser> {
  const uid = decoded.uid;
  const email = (decoded.email ?? '').trim().toLowerCase();
  const displayName =
    (typeof decoded.name === 'string' && decoded.name.trim()) ||
    email.split('@')[0] ||
    'Candidate';
  const photoUrl = typeof decoded.picture === 'string' ? decoded.picture : null;

  try {
    const existing = await db.select().from(users).where(eq(users.uid, uid)).limit(1);
    const shouldBeAdmin = isConfiguredAdmin(email);

    if (existing.length > 0) {
      const current = existing[0];
      const nextRole = shouldBeAdmin ? 'admin' : current.role;
      const [updated] = await db
        .update(users)
        .set({
          email: email || current.email,
          displayName,
          photoUrl,
          role: nextRole,
          updatedAt: new Date(),
        })
        .where(eq(users.id, current.id))
        .returning({
          id: users.id,
          uid: users.uid,
          email: users.email,
          displayName: users.displayName,
          photoUrl: users.photoUrl,
          role: users.role,
        });
      return updated;
    }

    const [inserted] = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName,
        photoUrl,
        role: shouldBeAdmin ? 'admin' : 'student',
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName,
          photoUrl,
          updatedAt: new Date(),
        },
      })
      .returning({
        id: users.id,
        uid: users.uid,
        email: users.email,
        displayName: users.displayName,
        photoUrl: users.photoUrl,
        role: users.role,
      });

    return inserted;
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Authentication profile sync failed.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing bearer token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty bearer token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.firebaseUser = decoded;
    req.dbUser = await upsertUserFromToken(decoded);
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session token' });
  }
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  if (!req.dbUser || req.dbUser.role !== 'admin') {
    res.status(403).json({ error: 'Forbidden: Administrator access required' });
    return;
  }
  next();
};
