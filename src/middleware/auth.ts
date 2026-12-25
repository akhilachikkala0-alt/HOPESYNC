import type { NextFunction, Request, Response } from 'express';
import { getUserById } from '../db/queries.ts';
import { isAppJwt, verifyAccessToken } from '../lib/auth-security.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export interface AuthenticatedPrincipal {
  uid: string;
  email?: string;
  name?: string;
  email_verified?: boolean;
  authProvider: 'google' | 'email' | 'both';
  dbUserId?: number;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedPrincipal;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Please sign in to continue.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Missing session token.' });
    return;
  }

  // Path 1: Email/password HS256 JWT issued by this server
  if (isAppJwt(token)) {
    const payload = verifyAccessToken(token);
    if (!payload) {
      res.status(401).json({ error: 'Unauthorized: Invalid or expired session token.' });
      return;
    }
    try {
      const dbUser = await getUserById(payload.sub);
      if (!dbUser) {
        res.status(401).json({ error: 'Unauthorized: Account no longer exists.' });
        return;
      }
      req.user = {
        uid: dbUser.uid,
        email: dbUser.email,
        name: dbUser.displayName ?? undefined,
        authProvider:
          dbUser.authProvider === 'email' || dbUser.authProvider === 'both'
            ? dbUser.authProvider
            : 'google',
        dbUserId: dbUser.id,
      };
      next();
      return;
    } catch (error) {
      console.error('Error verifying app JWT user:', error);
      res.status(500).json({ error: 'Authentication verification failed.' });
      return;
    }
  }

  // Path 2: Firebase Google Sign-In ID token (any valid Google account)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      name: typeof decoded.name === 'string' ? decoded.name : undefined,
      email_verified: Boolean(decoded.email_verified),
      authProvider: 'google',
    };
    next();
    return;
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session.' });
    return;
  }
};
