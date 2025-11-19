import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { validateDto } from "../../../utils/validation";
import {
  CreatePromoCodeDto,
  ValidatePromoCodeDto,
} from "../dto/promo.dto";
import { PromoCodeService } from "../services/promo.service";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";
import { adminOnly } from "../../auth/guards/roles.guard";

export class PromoCodeController {
  private router: Router;
  private promoCodeService: PromoCodeService;

  constructor() {
    this.router = Router();
    this.promoCodeService = new PromoCodeService();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    this.router.post(
      "/validate",
      validateDto(ValidatePromoCodeDto),
      this.validatePromoCode
    );
    this.router.post(
      "/apply/:orderId",
      jwtAuthMiddleware(),
      this.applyPromoCode
    );
    this.router.post(
      "/",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(CreatePromoCodeDto),
      this.createPromoCode
    );
  }

  private validatePromoCode = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as ValidatePromoCodeDto;
      const result = await this.promoCodeService.validatePromoCode(dto);
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Invalid promo code",
      });
    }
  };

  private applyPromoCode = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const code = req.body.code as string;
      if (!code) {
        return res.status(400).json({
          success: false,
          message: "Promo code is required",
        });
      }

      const result = await this.promoCodeService.applyPromoCode(
        req.params.orderId,
        code
      );
      res.json({
        success: true,
        data: result,
        alert: {
          type: "success",
          title: "Promo Code Applied!",
          message: `Discount of ₹${result.discount} applied successfully`,
        },
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to apply promo code",
        alert: {
          type: "error",
          title: "Promo Code Invalid",
          message:
            error instanceof Error
              ? error.message
              : "Failed to apply promo code",
        },
      });
    }
  };

  private createPromoCode = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as CreatePromoCodeDto;
      const promoCode = await this.promoCodeService.createPromoCode(dto);
      res.status(201).json({ success: true, data: promoCode });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to create promo code",
      });
    }
  };
}

