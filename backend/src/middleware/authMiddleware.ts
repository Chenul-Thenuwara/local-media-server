import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import User from '../models/User';
import { getUserIdFromPayload } from '../utils/tokenPayload';
import { getSettingsForUser } from '../utils/serverSettings';

export const protect = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  let token: string | undefined;

  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const jwtSecret = process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production';
      const decoded = jwt.verify(token, jwtSecret);
      const userId = getUserIdFromPayload(decoded);
      if (!userId) {
        res.status(401).json({ message: 'Not authorized, token failed' });
        return;
      }

      // Attach user to request
      // @ts-ignore
      req.user = await User.findById(userId).select('-password');

      if (!req.user) {
        res.status(401).json({ message: 'User not found' });
        return;
      }

      // Maintenance mode: only the account's admins keep access
      // @ts-ignore
      if (req.user.role !== 'admin' && (await getSettingsForUser(req.user)).maintenanceMode) {
        res.status(503).json({ message: 'This server is under maintenance. Try again later.', maintenance: true });
        return;
      }

      next();
      return;
    } catch (error) {
      res.status(401).json({ message: 'Not authorized, token failed' });
      return;
    }
  }

  if (!token) {
    res.status(401).json({ message: 'Not authorized, no token' });
    return;
  }
};

export const admin = (req: Request, res: Response, next: NextFunction) => {
  // @ts-ignore
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ message: 'Not authorized as an admin' });
  }
};

// Recognises the user when a valid token is sent, without requiring one
// (public routes that personalise their answer, e.g. TMDB language)
export const optionalAuth = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) {
    try {
      const jwtSecret = process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production';
      const userId = getUserIdFromPayload(jwt.verify(header.split(' ')[1], jwtSecret));
      // @ts-ignore
      if (userId) req.user = await User.findById(userId).select('-password');
    } catch {
      // invalid token: treat as anonymous
    }
  }
  next();
};
