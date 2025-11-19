import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { ComparisonService } from "../services/comparison.service";

export class ComparisonController {
  private router: Router;
  private comparisonService: ComparisonService;

  constructor() {
    this.router = Router();
    this.comparisonService = new ComparisonService();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    this.router.get("/", this.compareProducts);
  }

  private compareProducts = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const productIds = req.query.ids;
      if (!productIds) {
        return res.status(400).json({
          success: false,
          message: "Product IDs are required",
        });
      }

      const idsArray: string[] = Array.isArray(productIds)
        ? (productIds as string[]).map((id) => String(id).trim())
        : typeof productIds === "string"
          ? productIds.split(",").map((id) => id.trim())
          : [];

      if (idsArray.length < 2) {
        return res.status(400).json({
          success: false,
          message: "At least 2 product IDs are required",
        });
      }

      const comparison = await this.comparisonService.compareProducts(idsArray);
      res.json({ success: true, data: comparison });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to compare products",
      });
    }
  };
}

