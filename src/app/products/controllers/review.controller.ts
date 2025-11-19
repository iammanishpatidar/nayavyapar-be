import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { validateDto } from "../../../utils/validation";
import { ReviewService } from "../services/review.service";
import {
  CreateReviewDto,
  UpdateReviewDto,
} from "../dto/product.dto";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";
import { adminOnly } from "../../auth/guards/roles.guard";

export class ReviewController {
  private router: Router;

  constructor(private reviewService: ReviewService) {
    this.router = Router();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    this.router.get("/product/:productId", this.getProductReviews);
    this.router.get("/product/:productId/stats", this.getProductRatingStats);

    this.router.post(
      "/",
      jwtAuthMiddleware(),
      validateDto(CreateReviewDto),
      this.createReview
    );

    this.router.patch(
      "/:id",
      jwtAuthMiddleware(),
      validateDto(UpdateReviewDto, true),
      this.updateReview
    );

    this.router.delete("/:id", jwtAuthMiddleware(), this.deleteReview);
  }

  private getProductReviews = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const page = req.query.page ? Number(req.query.page) : 1;
      const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 20;
      const result = await this.reviewService.getProductReviews(
        req.params.productId,
        page,
        pageSize
      );
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to load reviews",
      });
    }
  };

  private getProductRatingStats = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const stats = await this.reviewService.getProductRatingStats(
        req.params.productId
      );
      res.json({ success: true, data: stats });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load rating statistics",
      });
    }
  };

  private createReview = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as CreateReviewDto;
      const review = await this.reviewService.createReview(dto, context);
      res.status(201).json({ success: true, data: review });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to create review",
      });
    }
  };

  private updateReview = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as UpdateReviewDto;
      const review = await this.reviewService.updateReview(
        req.params.id,
        dto,
        context
      );
      res.json({ success: true, data: review });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to update review",
      });
    }
  };

  private deleteReview = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      await this.reviewService.deleteReview(req.params.id, context);
      res.json({ success: true, message: "Review deleted" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to delete review",
      });
    }
  };

  private getContext(req: AuthenticatedRequest) {
    if (!req.user) {
      throw new Error("User context missing");
    }
    return {
      userId: req.user.userId,
      role: req.user.role as import("@prisma/client").Role,
    };
  }
}

