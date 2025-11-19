import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { validateDto } from "../../../utils/validation";
import {
  UpdateUserDto,
  UserFiltersDto,
  BulkProductOperationDto,
  UpdateInventoryDto,
  ModerateReviewDto,
  CreateBannerDto,
  UpdateBannerDto,
  UpdateHomepageContentDto,
  CreateSupportTicketDto,
  UpdateSupportTicketDto,
  AddSupportMessageDto,
  CreateProductAttributeDto,
  AnalyticsFiltersDto,
} from "../dto/admin.dto";
import { UserManagementService } from "../services/user-management.service";
import { ProductManagementService } from "../services/product-management.service";
import { InventoryManagementService } from "../services/inventory-management.service";
import { AttributeManagementService } from "../services/attribute-management.service";
import { ContentManagementService } from "../services/content-management.service";
import { ReviewModerationService } from "../services/review-moderation.service";
import { SupportService } from "../services/support.service";
import { AnalyticsService } from "../services/analytics.service";
import { OrderHistoryService } from "../../order/services/order-history.service";
import { PromoCodeService } from "../../checkout/services/promo.service";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";
import { adminOnly } from "../../auth/guards/roles.guard";

export class AdminController {
  private router: Router;
  private userService: UserManagementService;
  private productService: ProductManagementService;
  private inventoryService: InventoryManagementService;
  private attributeService: AttributeManagementService;
  private contentService: ContentManagementService;
  private reviewService: ReviewModerationService;
  private supportService: SupportService;
  private analyticsService: AnalyticsService;
  private orderService: OrderHistoryService;
  private promoService: PromoCodeService;

  constructor() {
    this.router = Router();
    this.userService = new UserManagementService();
    this.productService = new ProductManagementService();
    this.inventoryService = new InventoryManagementService();
    this.attributeService = new AttributeManagementService();
    this.contentService = new ContentManagementService();
    this.reviewService = new ReviewModerationService();
    this.supportService = new SupportService();
    this.analyticsService = new AnalyticsService();
    this.orderService = new OrderHistoryService();
    this.promoService = new PromoCodeService();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    // Analytics & Dashboard
    this.router.get(
      "/dashboard",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getDashboard
    );
    this.router.get(
      "/analytics/sales",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getSalesReport
    );

    // User Management
    this.router.get(
      "/users",
      jwtAuthMiddleware(),
      adminOnly(),
      this.listUsers
    );
    this.router.get(
      "/users/stats",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getUserStats
    );
    this.router.get(
      "/users/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getUserById
    );
    this.router.patch(
      "/users/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(UpdateUserDto, true),
      this.updateUser
    );
    this.router.delete(
      "/users/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      this.deleteUser
    );

    // Product Management
    this.router.get(
      "/products",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getAllProducts
    );
    this.router.get(
      "/products/stats",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getProductStats
    );
    this.router.post(
      "/products/bulk",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(BulkProductOperationDto),
      this.bulkProductOperation
    );

    // Inventory Management
    this.router.post(
      "/inventory",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(UpdateInventoryDto),
      this.updateInventory
    );
    this.router.get(
      "/inventory/report",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getInventoryReport
    );

    // Attribute Management
    this.router.get(
      "/attributes",
      jwtAuthMiddleware(),
      adminOnly(),
      this.listAttributes
    );
    this.router.get(
      "/attributes/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getAttributeById
    );
    this.router.post(
      "/attributes",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(CreateProductAttributeDto),
      this.createAttribute
    );
    this.router.patch(
      "/attributes/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(CreateProductAttributeDto, true),
      this.updateAttribute
    );
    this.router.delete(
      "/attributes/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      this.deleteAttribute
    );

    // Order Management
    this.router.get(
      "/orders",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getAllOrders
    );

    // Promo Code Management
    this.router.get(
      "/promo-codes",
      jwtAuthMiddleware(),
      adminOnly(),
      this.listPromoCodes
    );

    // Content Management
    this.router.get(
      "/banners",
      jwtAuthMiddleware(),
      adminOnly(),
      this.listBanners
    );
    this.router.post(
      "/banners",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(CreateBannerDto),
      this.createBanner
    );
    this.router.patch(
      "/banners/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(UpdateBannerDto, true),
      this.updateBanner
    );
    this.router.delete(
      "/banners/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      this.deleteBanner
    );
    this.router.get(
      "/homepage",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getHomepageContent
    );
    this.router.put(
      "/homepage/:section",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(UpdateHomepageContentDto, true),
      this.updateHomepageContent
    );

    // Review Moderation
    this.router.get(
      "/reviews/pending",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getPendingReviews
    );
    this.router.get(
      "/reviews/stats",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getReviewStats
    );
    this.router.patch(
      "/reviews/:id/moderate",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(ModerateReviewDto),
      this.moderateReview
    );

    // Customer Support
    this.router.get(
      "/support/tickets",
      jwtAuthMiddleware(),
      adminOnly(),
      this.listTickets
    );
    this.router.get(
      "/support/tickets/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getTicketById
    );
    this.router.post(
      "/support/tickets",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(CreateSupportTicketDto),
      this.createTicket
    );
    this.router.patch(
      "/support/tickets/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(UpdateSupportTicketDto, true),
      this.updateTicket
    );
    this.router.post(
      "/support/tickets/:id/messages",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(AddSupportMessageDto),
      this.addMessage
    );
    this.router.get(
      "/support/stats",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getSupportStats
    );
  }

  // Analytics
  private getDashboard = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const filters: AnalyticsFiltersDto = {
        fromDate: req.query.fromDate as string,
        toDate: req.query.toDate as string,
        groupBy: req.query.groupBy as "day" | "week" | "month",
      };
      const data = await this.analyticsService.getDashboardData(filters);
      res.json({ success: true, data });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to load dashboard",
      });
    }
  };

  private getSalesReport = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const filters: AnalyticsFiltersDto = {
        fromDate: req.query.fromDate as string,
        toDate: req.query.toDate as string,
      };
      const report = await this.analyticsService.getSalesReport(filters);
      res.json({ success: true, data: report });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load sales report",
      });
    }
  };

  // User Management
  private listUsers = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const filters: UserFiltersDto = {
        role: req.query.role as any,
        isActive:
          req.query.isActive === "true"
            ? true
            : req.query.isActive === "false"
            ? false
            : undefined,
        search: req.query.search as string,
        page: req.query.page ? Number(req.query.page) : undefined,
        pageSize: req.query.pageSize
          ? Number(req.query.pageSize)
          : undefined,
      };
      const users = await this.userService.listUsers(filters);
      res.json({ success: true, data: users });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to load users",
      });
    }
  };

  private getUserStats = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const stats = await this.userService.getUserStats();
      res.json({ success: true, data: stats });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load user statistics",
      });
    }
  };

  private getUserById = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const user = await this.userService.getUserById(req.params.id);
      res.json({ success: true, data: user });
    } catch (error) {
      res.status(404).json({
        success: false,
        message:
          error instanceof Error ? error.message : "User not found",
      });
    }
  };

  private updateUser = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as UpdateUserDto;
      const user = await this.userService.updateUser(req.params.id, dto);
      res.json({ success: true, data: user });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to update user",
      });
    }
  };

  private deleteUser = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      await this.userService.deleteUser(req.params.id);
      res.json({ success: true, message: "User deleted successfully" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to delete user",
      });
    }
  };

  // Product Management
  private getAllProducts = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const filters = {
        status: req.query.status as any,
        sellerId: req.query.sellerId as string,
        search: req.query.search as string,
        page: req.query.page ? Number(req.query.page) : undefined,
        pageSize: req.query.pageSize
          ? Number(req.query.pageSize)
          : undefined,
      };
      const products = await this.productService.getAllProducts(filters);
      res.json({ success: true, data: products });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to load products",
      });
    }
  };

  private getProductStats = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const stats = await this.productService.getProductStats();
      res.json({ success: true, data: stats });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load product statistics",
      });
    }
  };

  private bulkProductOperation = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as BulkProductOperationDto;
      const result = await this.productService.bulkProductOperation(dto);
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to perform bulk operation",
      });
    }
  };

  // Inventory Management
  private updateInventory = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as UpdateInventoryDto;
      const result = await this.inventoryService.updateInventory(dto);
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to update inventory",
      });
    }
  };

  private getInventoryReport = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const report = await this.inventoryService.getInventoryReport();
      res.json({ success: true, data: report });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load inventory report",
      });
    }
  };

  // Attribute Management
  private listAttributes = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const attributes = await this.attributeService.listAttributes();
      res.json({ success: true, data: attributes });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load attributes",
      });
    }
  };

  private getAttributeById = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const attribute = await this.attributeService.getAttributeById(
        req.params.id
      );
      res.json({ success: true, data: attribute });
    } catch (error) {
      res.status(404).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Attribute not found",
      });
    }
  };

  private createAttribute = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as CreateProductAttributeDto;
      const attribute = await this.attributeService.createAttribute(dto);
      res.json({ success: true, data: attribute });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to create attribute",
      });
    }
  };

  private updateAttribute = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as Partial<CreateProductAttributeDto>;
      const attribute = await this.attributeService.updateAttribute(
        req.params.id,
        dto
      );
      res.json({ success: true, data: attribute });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to update attribute",
      });
    }
  };

  private deleteAttribute = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      await this.attributeService.deleteAttribute(req.params.id);
      res.json({ success: true, message: "Attribute deleted successfully" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to delete attribute",
      });
    }
  };

  // Order Management
  private getAllOrders = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const filters = {
        status: req.query.status as any,
        fromDate: req.query.fromDate as string,
        toDate: req.query.toDate as string,
        page: req.query.page ? Number(req.query.page) : undefined,
        pageSize: req.query.pageSize
          ? Number(req.query.pageSize)
          : undefined,
      };
      // Admin can see all orders, no context needed
      const orders = await this.orderService.getOrderHistory(filters);
      res.json({ success: true, data: orders });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to load orders",
      });
    }
  };

  // Promo Code Management
  private listPromoCodes = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      // Use PromoCodeService's listPromoCodes method if available
      // For now, query directly from prisma
      const { prisma } = await import("../../../lib/prisma");
      const promoCodes = await prisma.promoCode.findMany({
        orderBy: { createdAt: "desc" },
      });
      res.json({ success: true, data: promoCodes });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load promo codes",
      });
    }
  };

  // Content Management
  private listBanners = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const banners = await this.contentService.listBanners({
        type: req.query.type as string,
        status: req.query.status as any,
      });
      res.json({ success: true, data: banners });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to load banners",
      });
    }
  };

  private createBanner = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as CreateBannerDto;
      const banner = await this.contentService.createBanner(dto);
      res.json({ success: true, data: banner });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to create banner",
      });
    }
  };

  private updateBanner = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as UpdateBannerDto;
      const banner = await this.contentService.updateBanner(
        req.params.id,
        dto
      );
      res.json({ success: true, data: banner });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to update banner",
      });
    }
  };

  private deleteBanner = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      await this.contentService.deleteBanner(req.params.id);
      res.json({ success: true, message: "Banner deleted successfully" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to delete banner",
      });
    }
  };

  private getHomepageContent = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const content = await this.contentService.getHomepageContent();
      res.json({ success: true, data: content });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load homepage content",
      });
    }
  };

  private updateHomepageContent = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as UpdateHomepageContentDto;
      const content = await this.contentService.updateHomepageContent(
        req.params.section,
        dto
      );
      res.json({ success: true, data: content });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to update homepage content",
      });
    }
  };

  // Review Moderation
  private getPendingReviews = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const page = req.query.page ? Number(req.query.page) : 1;
      const pageSize = req.query.pageSize
        ? Number(req.query.pageSize)
        : 20;
      const reviews = await this.reviewService.getPendingReviews(
        page,
        pageSize
      );
      res.json({ success: true, data: reviews });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load pending reviews",
      });
    }
  };

  private getReviewStats = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const stats = await this.reviewService.getReviewStats();
      res.json({ success: true, data: stats });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load review statistics",
      });
    }
  };

  private moderateReview = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as ModerateReviewDto;
      const review = await this.reviewService.moderateReview(
        req.params.id,
        dto
      );
      res.json({ success: true, data: review });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to moderate review",
      });
    }
  };

  // Customer Support
  private listTickets = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const filters = {
        status: req.query.status as any,
        priority: req.query.priority as any,
        assignedTo: req.query.assignedTo as string,
        page: req.query.page ? Number(req.query.page) : undefined,
        pageSize: req.query.pageSize
          ? Number(req.query.pageSize)
          : undefined,
      };
      const tickets = await this.supportService.listTickets(filters);
      res.json({ success: true, data: tickets });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load support tickets",
      });
    }
  };

  private getTicketById = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const ticket = await this.supportService.getTicketById(req.params.id);
      res.json({ success: true, data: ticket });
    } catch (error) {
      res.status(404).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Ticket not found",
      });
    }
  };

  private createTicket = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as CreateSupportTicketDto;
      const ticket = await this.supportService.createTicket(dto);
      res.json({ success: true, data: ticket });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to create ticket",
      });
    }
  };

  private updateTicket = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as UpdateSupportTicketDto;
      const ticket = await this.supportService.updateTicket(
        req.params.id,
        dto
      );
      res.json({ success: true, data: ticket });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to update ticket",
      });
    }
  };

  private addMessage = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as AddSupportMessageDto;
      const message = await this.supportService.addMessage(
        req.params.id,
        dto,
        req.user?.userId
      );
      res.json({ success: true, data: message });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to add message",
      });
    }
  };

  private getSupportStats = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const stats = await this.supportService.getSupportStats();
      res.json({ success: true, data: stats });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load support statistics",
      });
    }
  };
}

