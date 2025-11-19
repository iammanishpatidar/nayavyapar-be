import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { validateDto } from "../../../utils/validation";
import {
  InitiatePaymentDto,
  VerifyPaymentDto,
} from "../dto/checkout.dto";
import { PaymentService } from "../services/payment.service";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";

export class PaymentController {
  private router: Router;
  private paymentService: PaymentService;

  constructor() {
    this.router = Router();
    this.paymentService = new PaymentService();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    this.router.get("/methods", this.getPaymentMethods);
    this.router.post(
      "/initiate",
      validateDto(InitiatePaymentDto),
      this.initiatePayment
    );
    this.router.post(
      "/verify",
      validateDto(VerifyPaymentDto),
      this.verifyPayment
    );
  }

  private getPaymentMethods = async (
    _req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const methods = await this.paymentService.getPaymentMethods();
      res.json({ success: true, data: methods });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load payment methods",
      });
    }
  };

  private initiatePayment = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as InitiatePaymentDto;
      const result = await this.paymentService.initiatePayment(dto);
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to initiate payment",
      });
    }
  };

  private verifyPayment = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as VerifyPaymentDto;
      const result = await this.paymentService.verifyPayment(dto);

      // Return success with alert message
      res.json({
        success: true,
        data: result,
        alert: {
          type: "success",
          title: "Payment Successful!",
          message: result.message,
        },
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Payment verification failed",
        alert: {
          type: "error",
          title: "Payment Failed",
          message:
            error instanceof Error
              ? error.message
              : "Payment verification failed",
        },
      });
    }
  };
}

