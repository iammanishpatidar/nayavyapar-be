import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { validateDto } from "../../../utils/validation";
import {
  CreateShippingMethodDto,
  CalculateShippingDto,
} from "../dto/shipping.dto";
import { ShippingService } from "../services/shipping.service";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";
import { adminOnly } from "../../auth/guards/roles.guard";

export class ShippingController {
  private router: Router;
  private shippingService: ShippingService;

  constructor() {
    this.router = Router();
    this.shippingService = new ShippingService();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    this.router.get("/methods", this.listShippingMethods);
    this.router.get("/methods/:id", this.getShippingMethod);
    this.router.post(
      "/calculate",
      validateDto(CalculateShippingDto),
      this.calculateShipping
    );
    this.router.post(
      "/methods",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(CreateShippingMethodDto),
      this.createShippingMethod
    );
  }

  private listShippingMethods = async (
    _req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const methods = await this.shippingService.listShippingMethods();
      res.json({ success: true, data: methods });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load shipping methods",
      });
    }
  };

  private getShippingMethod = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const method = await this.shippingService.getShippingMethodById(
        req.params.id
      );
      res.json({ success: true, data: method });
    } catch (error) {
      res.status(404).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Shipping method not found",
      });
    }
  };

  private calculateShipping = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as CalculateShippingDto;
      const result = await this.shippingService.calculateShipping(dto);
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to calculate shipping",
      });
    }
  };

  private createShippingMethod = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as CreateShippingMethodDto;
      const method = await this.shippingService.createShippingMethod(dto);
      res.status(201).json({ success: true, data: method });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to create shipping method",
      });
    }
  };
}

