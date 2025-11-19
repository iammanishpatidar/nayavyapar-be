import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { validateDto } from "../../../utils/validation";
import { CreateCheckoutDto } from "../dto/checkout.dto";
import { CheckoutService } from "../services/checkout.service";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";

export class CheckoutController {
  private router: Router;
  private checkoutService: CheckoutService;

  constructor() {
    this.router = Router();
    this.checkoutService = new CheckoutService();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    // Guest checkout (no auth required)
    this.router.post(
      "/guest",
      validateDto(CreateCheckoutDto),
      this.createGuestCheckout
    );

    // Authenticated checkout
    this.router.post(
      "/",
      jwtAuthMiddleware(),
      validateDto(CreateCheckoutDto),
      this.createCheckout
    );

    this.router.get(
      "/summary",
      jwtAuthMiddleware(),
      this.getCheckoutSummary
    );
  }

  private createGuestCheckout = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as CreateCheckoutDto;
      if (!dto.guestCheckout) {
        return res.status(400).json({
          success: false,
          message: "Guest checkout information is required",
        });
      }

      const result = await this.checkoutService.createCheckout(dto, {});
      res.status(201).json({
        success: true,
        data: result,
        message: "Order created successfully",
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to create checkout",
      });
    }
  };

  private createCheckout = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as CreateCheckoutDto;
      const result = await this.checkoutService.createCheckout(dto, context);
      res.status(201).json({
        success: true,
        data: result,
        message: "Order created successfully",
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to create checkout",
      });
    }
  };

  private getCheckoutSummary = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const summary = await this.checkoutService.getCheckoutSummary(context);
      res.json({ success: true, data: summary });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to get checkout summary",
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

