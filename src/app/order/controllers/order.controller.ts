import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { prisma } from "../../../lib/prisma";
import { validateDto } from "../../../utils/validation";
import {
  UpdateOrderStatusDto,
  CancelOrderDto,
  UpdateOrderAddressDto,
  UpdateOrderItemQuantityDto,
  OrderHistoryFiltersDto,
} from "../dto/order.dto";
import { OrderTrackingService } from "../services/order-tracking.service";
import { OrderHistoryService } from "../services/order-history.service";
import { InvoiceService } from "../services/invoice.service";
import { OrderCancellationService } from "../services/order-cancellation.service";
import { OrderModificationService } from "../services/order-modification.service";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";
import { adminOrSeller } from "../../auth/guards/roles.guard";

export class OrderController {
  private router: Router;
  private trackingService: OrderTrackingService;
  private historyService: OrderHistoryService;
  private invoiceService: InvoiceService;
  private cancellationService: OrderCancellationService;
  private modificationService: OrderModificationService;

  constructor() {
    this.router = Router();
    this.trackingService = new OrderTrackingService();
    this.historyService = new OrderHistoryService();
    this.invoiceService = new InvoiceService();
    this.cancellationService = new OrderCancellationService();
    this.modificationService = new OrderModificationService();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    // Order tracking
    this.router.get("/:id/tracking", this.getOrderTracking);
    this.router.patch(
      "/:id/status",
      jwtAuthMiddleware(),
      adminOrSeller(),
      validateDto(UpdateOrderStatusDto),
      this.updateOrderStatus
    );

    // Order history
    this.router.get("/", jwtAuthMiddleware(), this.getOrderHistory);
    this.router.get("/:id", jwtAuthMiddleware(), this.getOrderById);

    // Guest order lookup
    this.router.get("/guest/:orderNumber", this.getGuestOrder);

    // Order cancellation
    this.router.post(
      "/:id/cancel",
      jwtAuthMiddleware(),
      validateDto(CancelOrderDto, true),
      this.cancelOrder
    );

    // Order modifications
    this.router.patch(
      "/:id/address",
      jwtAuthMiddleware(),
      validateDto(UpdateOrderAddressDto, true),
      this.updateOrderAddress
    );
    this.router.patch(
      "/:id/items",
      jwtAuthMiddleware(),
      validateDto(UpdateOrderItemQuantityDto),
      this.updateOrderItemQuantity
    );

    // Invoices
    this.router.post(
      "/:id/invoice",
      jwtAuthMiddleware(),
      this.generateInvoice
    );
    this.router.get("/invoices/:invoiceId", jwtAuthMiddleware(), this.getInvoice);
  }

  private getOrderTracking = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const tracking = await this.trackingService.getOrderTracking(
        req.params.id
      );
      res.json({ success: true, data: tracking });
    } catch (error) {
      res.status(404).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Order not found",
      });
    }
  };

  private updateOrderStatus = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as UpdateOrderStatusDto;
      const result = await this.trackingService.updateOrderStatus(
        req.params.id,
        dto
      );
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to update order status",
      });
    }
  };

  private getOrderHistory = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const filters: OrderHistoryFiltersDto = {
        status: req.query.status as any,
        fromDate: req.query.fromDate as string,
        toDate: req.query.toDate as string,
        page: req.query.page ? Number(req.query.page) : undefined,
        pageSize: req.query.pageSize
          ? Number(req.query.pageSize)
          : undefined,
      };
      const history = await this.historyService.getOrderHistory(
        filters,
        context
      );
      res.json({ success: true, data: history });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load order history",
      });
    }
  };

  private getOrderById = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const order = await this.historyService.getOrderById(
        req.params.id,
        context
      );
      res.json({ success: true, data: order });
    } catch (error) {
      res.status(404).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Order not found",
      });
    }
  };

  private getGuestOrder = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const order = await prisma.order.findUnique({
        where: { orderNumber: req.params.orderNumber },
        include: {
          tracking: {
            orderBy: { createdAt: "desc" },
          },
        },
      });

      if (!order) {
        return res.status(404).json({
          success: false,
          message: "Order not found",
        });
      }

      // Return limited info for guest lookup
      res.json({
        success: true,
        data: {
          orderNumber: order.orderNumber,
          status: order.status,
          trackingNumber: order.trackingNumber,
          timeline: order.tracking.map((track) => ({
            status: track.status,
            description: track.description,
            location: track.location,
            timestamp: track.createdAt,
          })),
        },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to load order",
      });
    }
  };

  private cancelOrder = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as CancelOrderDto;
      const result = await this.cancellationService.cancelOrder(
        req.params.id,
        dto,
        context
      );
      res.json({
        success: true,
        data: result,
        alert: {
          type: "success",
          title: "Order Cancelled",
          message: result.message,
        },
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to cancel order",
        alert: {
          type: "error",
          title: "Cancellation Failed",
          message:
            error instanceof Error
              ? error.message
              : "Failed to cancel order",
        },
      });
    }
  };

  private updateOrderAddress = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as UpdateOrderAddressDto;
      const result = await this.modificationService.updateOrderAddress(
        req.params.id,
        dto,
        context
      );
      res.json({
        success: true,
        data: result,
        alert: {
          type: "success",
          title: "Address Updated",
          message: result.message,
        },
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to update order address",
      });
    }
  };

  private updateOrderItemQuantity = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as UpdateOrderItemQuantityDto;
      const result = await this.modificationService.updateOrderItemQuantity(
        req.params.id,
        dto,
        context
      );
      res.json({
        success: true,
        data: result,
        alert: {
          type: "success",
          title: "Quantity Updated",
          message: result.message,
        },
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to update order item quantity",
      });
    }
  };

  private generateInvoice = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const invoice = await this.invoiceService.generateInvoice(
        req.params.id
      );
      res.json({
        success: true,
        data: invoice,
        alert: {
          type: "success",
          title: "Invoice Generated",
          message: `Invoice ${invoice.invoiceNumber} generated successfully`,
        },
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to generate invoice",
      });
    }
  };

  private getInvoice = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const invoice = await this.invoiceService.getInvoice(
        req.params.invoiceId
      );
      res.json({ success: true, data: invoice });
    } catch (error) {
      res.status(404).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Invoice not found",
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

