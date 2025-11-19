import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { ReminderService, CreateCartReminderDto, CreateStockAlertDto } from "../services/reminder.service";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";

export class ReminderController {
  private router: Router;
  private reminderService: ReminderService;

  constructor() {
    this.router = Router();
    this.reminderService = new ReminderService();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    // Cart reminders
    this.router.get(
      "/cart-reminders",
      jwtAuthMiddleware(),
      this.getCartReminders
    );
    this.router.post(
      "/cart-reminders",
      jwtAuthMiddleware(),
      this.createCartReminder
    );
    this.router.delete(
      "/cart-reminders/:id",
      jwtAuthMiddleware(),
      this.cancelCartReminder
    );

    // Stock alerts
    this.router.get(
      "/stock-alerts",
      jwtAuthMiddleware(),
      this.getStockAlerts
    );
    this.router.post(
      "/stock-alerts",
      jwtAuthMiddleware(),
      this.createStockAlert
    );
    this.router.delete(
      "/stock-alerts/:id",
      jwtAuthMiddleware(),
      this.removeStockAlert
    );
  }

  private getCartReminders = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const reminders = await this.reminderService.getCartReminders(context);
      res.json({ success: true, data: reminders });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load cart reminders",
      });
    }
  };

  private createCartReminder = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto: CreateCartReminderDto = {
        cartId: req.body.cartId,
        message: req.body.message,
        scheduledAt: new Date(req.body.scheduledAt),
      };
      const reminder = await this.reminderService.createCartReminder(
        dto,
        context
      );
      res.status(201).json({ success: true, data: reminder });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to create cart reminder",
      });
    }
  };

  private cancelCartReminder = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      await this.reminderService.cancelCartReminder(req.params.id, context);
      res.json({ success: true, message: "Reminder cancelled" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to cancel reminder",
      });
    }
  };

  private getStockAlerts = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const alerts = await this.reminderService.getStockAlerts(context);
      res.json({ success: true, data: alerts });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load stock alerts",
      });
    }
  };

  private createStockAlert = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto: CreateStockAlertDto = {
        productId: req.body.productId,
        variantId: req.body.variantId,
        threshold: req.body.threshold,
      };
      const alert = await this.reminderService.createStockAlert(dto, context);
      res.status(201).json({ success: true, data: alert });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to create stock alert",
      });
    }
  };

  private removeStockAlert = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      await this.reminderService.removeStockAlert(req.params.id, context);
      res.json({ success: true, message: "Stock alert removed" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to remove stock alert",
      });
    }
  };

  private getContext(req: AuthenticatedRequest) {
    if (!req.user) {
      throw new Error("User context missing");
    }
    return {
      userId: req.user.userId,
    };
  }
}

