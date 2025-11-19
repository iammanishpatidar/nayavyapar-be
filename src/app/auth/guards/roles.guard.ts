import {
  type Request as ExpressRequest,
  type Response as ExpressResponse,
  type NextFunction as ExpressNextFunction,
} from "express";
import { Role } from "@prisma/client";
import { AuthenticatedRequest } from "./jwt-auth.guard";

export class RolesGuard {
  constructor(private allowedRoles: Role[]) {}

  canActivate(
    req: AuthenticatedRequest,
    res: ExpressResponse
  ): boolean {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required",
      });
      return false;
    }

    const userRole = req.user.role as Role;
    if (!this.allowedRoles.includes(userRole)) {
      res.status(403).json({
        success: false,
        message: "Insufficient permissions",
      });
      return false;
    }

    return true;
  }
}

// Middleware factory function for Express
export function rolesMiddleware(...allowedRoles: Role[]) {
  const guard = new RolesGuard(allowedRoles);
  return (
    req: ExpressRequest,
    res: ExpressResponse,
    next: ExpressNextFunction
  ) => {
    const canActivate = guard.canActivate(
      req as AuthenticatedRequest,
      res
    );
    if (canActivate) {
      next();
    }
  };
}

// Convenience functions for specific roles
export function adminOnly() {
  return rolesMiddleware(Role.ADMIN);
}

export function sellerOnly() {
  return rolesMiddleware(Role.SELLER);
}

export function customerOnly() {
  return rolesMiddleware(Role.CUSTOMER);
}

export function adminOrSeller() {
  return rolesMiddleware(Role.ADMIN, Role.SELLER);
}

