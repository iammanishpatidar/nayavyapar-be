import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { ProductStatus, Role } from "@prisma/client";
import {
  ProductService,
  ProductFilters,
  RequestContext,
} from "../services/product.service";
import { validateDto } from "../../../utils/validation";
import {
  CreateProductDto, 
  UpdateProductDto,
  UpdateProductStatusDto,
} from "../dto/product.dto";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";
import { adminOrSeller } from "../../auth/guards/roles.guard";

export class ProductController {
  private router: Router;

  constructor(private productService: ProductService) {
    this.router = Router();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    /**
     * @swagger
     * /api/products:
     *   get:
     *     summary: List products with filters
     *     tags: [Products]
     *     parameters:
     *       - in: query
     *         name: search
     *         schema:
     *           type: string
     *         description: Search term
     *       - in: query
     *         name: categoryId
     *         schema:
     *           type: string
     *           format: uuid
     *       - in: query
     *         name: minPrice
     *         schema:
     *           type: number
     *       - in: query
     *         name: maxPrice
     *         schema:
     *           type: number
     *       - in: query
     *         name: minRating
     *         schema:
     *           type: number
     *           minimum: 1
     *           maximum: 5
     *       - in: query
     *         name: color
     *         schema:
     *           type: string
     *       - in: query
     *         name: size
     *         schema:
     *           type: string
     *       - in: query
     *         name: sortBy
     *         schema:
     *           type: string
     *           enum: [price_asc, price_desc, rating, newest, popular]
     *       - in: query
     *         name: page
     *         schema:
     *           type: integer
     *       - in: query
     *         name: pageSize
     *         schema:
     *           type: integer
     *     responses:
     *       200:
     *         description: Products list
     *         content:
     *           application/json:
     *             schema:
     *               allOf:
     *                 - $ref: '#/components/schemas/SuccessResponse'
     *                 - type: object
     *                   properties:
     *                     data:
     *                       type: object
     *                       properties:
     *                         items:
     *                           type: array
     *                           items:
     *                             $ref: '#/components/schemas/Product'
     *                         total:
     *                           type: integer
     *                         page:
     *                           type: integer
     *                         pageSize:
     *                           type: integer
     */
    this.router.get("/", this.listProducts);
    
    /**
     * @swagger
     * /api/products/{id}:
     *   get:
     *     summary: Get product by ID
     *     tags: [Products]
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema:
     *           type: string
     *           format: uuid
     *     responses:
     *       200:
     *         description: Product details
     *         content:
     *           application/json:
     *             schema:
     *               allOf:
     *                 - $ref: '#/components/schemas/SuccessResponse'
     *                 - type: object
     *                   properties:
     *                     data:
     *                       $ref: '#/components/schemas/Product'
     *       404:
     *         description: Product not found
     */
    this.router.get("/:id", this.getProduct);

    /**
     * @swagger
     * /api/products:
     *   post:
     *     summary: Create a new product (Admin/Seller only)
     *     tags: [Products]
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required:
     *               - name
     *               - price
     *               - categoryId
     *             properties:
     *               name:
     *                 type: string
     *               description:
     *                 type: string
     *               price:
     *                 type: number
     *               categoryId:
     *                 type: string
     *                 format: uuid
     *     responses:
     *       201:
     *         description: Product created
     *       400:
     *         description: Validation error
     *       401:
     *         description: Unauthorized
     *       403:
     *         description: Forbidden
     */
    this.router.post(
      "/",
      jwtAuthMiddleware(),
      adminOrSeller(),
      validateDto(CreateProductDto),
      this.createProduct
    );

    /**
     * @swagger
     * /api/products/{id}:
     *   put:
     *     summary: Update product (Admin/Seller only)
     *     tags: [Products]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema:
     *           type: string
     *           format: uuid
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *     responses:
     *       200:
     *         description: Product updated
     *       400:
     *         description: Validation error
     *       403:
     *         description: Forbidden
     */
    this.router.put(
      "/:id",
      jwtAuthMiddleware(),
      adminOrSeller(),
      validateDto(UpdateProductDto, true),
      this.updateProduct
    );

    this.router.patch(
      "/:id/status",
      jwtAuthMiddleware(),
      adminOrSeller(),
      validateDto(UpdateProductStatusDto),
      this.updateProductStatus
    );

    /**
     * @swagger
     * /api/products/{id}:
     *   delete:
     *     summary: Delete product (Admin/Seller only)
     *     tags: [Products]
     *     security:
     *       - bearerAuth: []
     *     parameters:
     *       - in: path
     *         name: id
     *         required: true
     *         schema:
     *           type: string
     *           format: uuid
     *     responses:
     *       200:
     *         description: Product deleted
     *       403:
     *         description: Forbidden
     *       404:
     *         description: Product not found
     */
    this.router.delete(
      "/:id",
      jwtAuthMiddleware(),
      adminOrSeller(),
      this.deleteProduct
    );
  }

  private listProducts = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const filters = this.parseFilters(req);
      const result = await this.productService.listProducts(filters);
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to load products",
      });
    }
  };

  private getProduct = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const product = await this.productService.getProductById(
        req.params.id
      );
      res.json({ success: true, data: product });
    } catch (error) {
      res.status(404).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Product not found",
      });
    }
  };

  private createProduct = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as CreateProductDto;
      const product = await this.productService.createProduct(dto, context);
      res.status(201).json({ success: true, data: product });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to create product",
      });
    }
  };

  private updateProduct = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as UpdateProductDto;
      const product = await this.productService.updateProduct(
        req.params.id,
        dto,
        context
      );
      res.json({ success: true, data: product });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to update product",
      });
    }
  };

  private updateProductStatus = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as UpdateProductStatusDto;
      const product = await this.productService.updateProductStatus(
        req.params.id,
        dto,
        context
      );
      res.json({ success: true, data: product });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to update status",
      });
    }
  };

  private deleteProduct = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      await this.productService.deleteProduct(req.params.id, context);
      res.json({ success: true, message: "Product deleted" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to delete product",
      });
    }
  };

  private parseFilters(req: ExpressRequest): ProductFilters {
    const filters: ProductFilters = {};
    if (req.query.search && typeof req.query.search === "string") {
      filters.search = req.query.search;
    }
    if (req.query.categoryId && typeof req.query.categoryId === "string") {
      filters.categoryId = req.query.categoryId;
    }
    if (req.query.categoryIds) {
      const rawValues = Array.isArray(req.query.categoryIds)
        ? req.query.categoryIds
        : [req.query.categoryIds];
      const normalized: string[] = rawValues
        .flatMap((value) =>
          typeof value === "string" ? value.split(",") : []
        )
        .map((value) => value.trim())
        .filter(Boolean);
      if (normalized.length > 0) {
        filters.categoryIds = normalized;
      }
    }
    if (req.query.sellerId && typeof req.query.sellerId === "string") {
      filters.sellerId = req.query.sellerId;
    }
    if (req.query.brandId && typeof req.query.brandId === "string") {
      filters.brandId = req.query.brandId;
    }
    if (req.query.brandName && typeof req.query.brandName === "string") {
      filters.brandName = req.query.brandName;
    }
    if (req.query.status && typeof req.query.status === "string") {
      filters.status = req.query.status as ProductStatus;
    }
    if (req.query.minPrice) {
      const minPrice = Number(req.query.minPrice);
      if (!isNaN(minPrice)) {
        filters.minPrice = minPrice;
      }
    }
    if (req.query.maxPrice) {
      const maxPrice = Number(req.query.maxPrice);
      if (!isNaN(maxPrice)) {
        filters.maxPrice = maxPrice;
      }
    }
    if (req.query.minRating) {
      const minRating = Number(req.query.minRating);
      if (!isNaN(minRating) && minRating >= 1 && minRating <= 5) {
        filters.minRating = minRating;
      }
    }
    if (req.query.color && typeof req.query.color === "string") {
      filters.color = req.query.color;
    }
    if (req.query.size && typeof req.query.size === "string") {
      filters.size = req.query.size;
    }
    if (req.query.sortBy && typeof req.query.sortBy === "string") {
      const validSortOptions = [
        "price_asc",
        "price_desc",
        "rating",
        "newest",
        "popular",
      ];
      if (validSortOptions.includes(req.query.sortBy)) {
        filters.sortBy = req.query.sortBy as ProductFilters["sortBy"];
      }
    }
    if (req.query.page) {
      filters.page = Number(req.query.page);
    }
    if (req.query.pageSize) {
      filters.pageSize = Number(req.query.pageSize);
    }
    return filters;
  }

  private getContext(req: AuthenticatedRequest): RequestContext {
    if (!req.user) {
      throw new Error("User context missing");
    }
    return {
      userId: req.user.userId,
      role: req.user.role as Role,
    };
  }
}

