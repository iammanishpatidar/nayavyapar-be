import {
  type Request as ExpressRequest,
  type Response as ExpressResponse,
  type NextFunction as ExpressNextFunction,
} from "express";
import { AuthService } from "../services/auth.service";

export interface AuthenticatedRequest extends ExpressRequest {
  user?: {
    userId: string;
    role: string;
  };
}

export class JwtAuthGuard {
  private authService: AuthService;

  constructor(authService?: AuthService) {
    this.authService = authService || new AuthService();
  }

  async canActivate(
    req: AuthenticatedRequest,
    res: ExpressResponse
  ): Promise<boolean> {
    try {
      // Get token from Authorization header
      const authHeader = req.headers.authorization;
      if (!authHeader || !authHeader.startsWith("Bearer ")) {
        res.status(401).json({
          success: false,
          message: "No token provided",
        });
        return false;
      }

      const token = authHeader.substring(7); // Remove "Bearer " prefix

      // Validate token
      const decoded = await this.authService.validateToken(token);

      // Attach user info to request
      req.user = {
        userId: decoded.userId,
        role: decoded.role,
      };

      return true;
    } catch (error) {
      res.status(401).json({
        success: false,
        message: error instanceof Error ? error.message : "Authentication failed",
      });
      return false;
    }
  }
}

// Middleware function for Express
export function jwtAuthMiddleware() {
  const guard = new JwtAuthGuard();
  return async (
    req: ExpressRequest,
    res: ExpressResponse,
    next: ExpressNextFunction
  ) => {
    const canActivate = await guard.canActivate(
      req as AuthenticatedRequest,
      res
    );
    if (canActivate) {
      next();
    }
  };
}

