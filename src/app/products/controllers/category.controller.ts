import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { validateDto } from "../../../utils/validation";
import { CreateCategoryDto, UpdateCategoryDto } from "../dto/product.dto";
import { CategoryService } from "../services/category.service";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";
import { adminOnly } from "../../auth/guards/roles.guard";

export class CategoryController {
  private router: Router;

  constructor(private categoryService: CategoryService) {
    this.router = Router();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    this.router.get("/", this.listCategories);
    this.router.get("/:id", this.getCategory);
    this.router.post(
      "/",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(CreateCategoryDto),
      this.createCategory
    );
    this.router.patch(
      "/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      validateDto(UpdateCategoryDto, true),
      this.updateCategory
    );
    this.router.delete(
      "/:id",
      jwtAuthMiddleware(),
      adminOnly(),
      this.deleteCategory
    );
  }

  private listCategories = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const includeChildren = req.query.includeChildren !== "false";
      const categories = await this.categoryService.listCategories(includeChildren);
      res.json({ success: true, data: categories });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to load categories",
      });
    }
  };

  private getCategory = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const category = await this.categoryService.getCategoryById(
        req.params.id
      );
      res.json({ success: true, data: category });
    } catch (error) {
      res.status(404).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Category not found",
      });
    }
  };

  private createCategory = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as CreateCategoryDto;
      const category = await this.categoryService.createCategory(dto);
      res.status(201).json({ success: true, data: category });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to create category",
      });
    }
  };

  private updateCategory = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const dto = req.body as UpdateCategoryDto;
      const category = await this.categoryService.updateCategory(
        req.params.id,
        dto
      );
      res.json({ success: true, data: category });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to update category",
      });
    }
  };

  private deleteCategory = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      await this.categoryService.deleteCategory(req.params.id);
      res.json({ success: true, message: "Category deleted" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to delete category",
      });
    }
  };
}



