import { Router, type Response } from "express";
import { validateDto } from "../../../utils/validation";
import {
  CreatePaymentMethodDto,
  UpdatePreferenceDto,
  UpdateProfileDto,
} from "../dto/user.dto";
import { UserService } from "../services/user.service";
import { jwtAuthMiddleware, AuthenticatedRequest } from "../../auth/guards/jwt-auth.guard";

export class UserController {
  private router: Router;

  constructor(private userService: UserService) {
    this.router = Router();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    this.router.get("/profile", jwtAuthMiddleware(), this.getProfile);
    this.router.patch(
      "/profile",
      jwtAuthMiddleware(),
      validateDto(UpdateProfileDto, true),
      this.updateProfile
    );

    this.router.get("/preferences", jwtAuthMiddleware(), this.getPreferences);
    this.router.patch(
      "/preferences",
      jwtAuthMiddleware(),
      validateDto(UpdatePreferenceDto, true),
      this.updatePreferences
    );

    this.router.get("/payment-methods", jwtAuthMiddleware(), this.listPaymentMethods);
    this.router.post(
      "/payment-methods",
      jwtAuthMiddleware(),
      validateDto(CreatePaymentMethodDto),
      this.createPaymentMethod
    );
    this.router.delete(
      "/payment-methods/:id",
      jwtAuthMiddleware(),
      this.deletePaymentMethod
    );
  }

  private getProfile = async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
    }
      const profile = await this.userService.getProfile(req.user.userId);
      res.json({ success: true, data: profile });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to load profile",
      });
    }
  };

  private updateProfile = async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
      }
      const updated = await this.userService.updateProfile(req.user.userId, req.body);
      res.json({ success: true, data: updated });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to update profile",
      });
    }
  };

  private getPreferences = async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
      }
      const preferences = await this.userService.getPreferences(req.user.userId);
      res.json({ success: true, data: preferences });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to load preferences",
      });
    }
  };

  private updatePreferences = async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
      }
      const preferences = await this.userService.updatePreferences(
        req.user.userId,
        req.body
      );
      res.json({ success: true, data: preferences });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to update preferences",
      });
    }
  };

  private listPaymentMethods = async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
      }
      const list = await this.userService.listPaymentMethods(req.user.userId);
      res.json({ success: true, data: list });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to list payment methods",
      });
    }
  };

  private createPaymentMethod = async (
    req: AuthenticatedRequest,
    res: Response
  ) => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
      }
      const method = await this.userService.createPaymentMethod(
        req.user.userId,
        req.body
      );
      res.status(201).json({ success: true, data: method });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to add payment method",
      });
    }
  };

  private deletePaymentMethod = async (
    req: AuthenticatedRequest,
    res: Response
  ) => {
    try {
      if (!req.user) {
        res.status(401).json({ success: false, message: "Unauthorized" });
        return;
      }
      await this.userService.deletePaymentMethod(req.user.userId, req.params.id);
      res.json({ success: true });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to delete payment method",
      });
    }
  };
}

