import type { NextFunction, Request, Response } from 'express';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifyPortalToken } from '../lib/crypto.ts';
import {
  ensurePersistentSessionSecret,
  findOrCreateMemberForFirebaseUser,
  getMemberById,
  getOrCreateFirebaseUser,
} from '../db/repository.ts';

export interface AuthenticatedMember {
  id: number;
  name: string;
  rank: string;
  serviceNumber: string;
  designation: string;
  loginId: string;
  email: string | null;
  avatarImage: string | null;
  status: string;
}

export interface AuthRequest extends Request {
  member?: AuthenticatedMember;
  authMode?: 'firebase' | 'portal';
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized: Missing access token' });
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Empty access token' });
  }

  if (token.startsWith('sg.')) {
    await ensurePersistentSessionSecret();
    const payload = verifyPortalToken(token);
    if (!payload) {
      return res
        .status(401)
        .json({ error: 'Unauthorized: Session expired or invalid' });
    }
    try {
      const member = await getMemberById(payload.memberId);
      if (!member) {
        return res.status(401).json({ error: 'Unauthorized: Member not found' });
      }
      req.member = {
        id: member.id,
        name: member.name,
        rank: member.rank,
        serviceNumber: member.serviceNumber,
        designation: member.designation,
        loginId: member.loginId,
        email: member.email,
        avatarImage: member.avatarImage ?? null,
        status: member.status,
      };
      req.authMode = 'portal';
      return next();
    } catch (error) {
      console.error('Portal auth lookup error:', error);
      return res.status(500).json({ error: 'Authentication verification failed' });
    }
  }

  try {
    const decodedToken = await adminAuth.verifyIdToken(token);
    const email = decodedToken.email || `${decodedToken.uid}@firebase.local`;
    await getOrCreateFirebaseUser(
      decodedToken.uid,
      email,
      decodedToken.name || null
    );
    const member = await findOrCreateMemberForFirebaseUser(
      decodedToken.uid,
      email,
      decodedToken.name || null
    );
    req.member = {
      id: member.id,
      name: member.name,
      rank: member.rank,
      serviceNumber: member.serviceNumber,
      designation: member.designation,
      loginId: member.loginId,
      email: member.email,
      avatarImage: member.avatarImage ?? null,
      status: member.status,
    };
    req.authMode = 'firebase';
    return next();
  } catch (error) {
    console.error('Firebase token verification error:', error);
    return res.status(401).json({ error: 'Unauthorized: Invalid credentials' });
  }
};

export const requireDesignation = (allowed: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.member) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!allowed.includes(req.member.designation)) {
      return res.status(403).json({
        error: `Access denied: ${req.member.designation} does not have permission for this action.`,
      });
    }
    return next();
  };
};
