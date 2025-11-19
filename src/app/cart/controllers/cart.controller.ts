import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { validateDto } from "../../../utils/validation";
import {
  AddToCartDto,
  UpdateCartItemDto,
  SaveForLaterDto,
  MoveToWishlistDto,
} from "../dto/cart.dto";
import { CartService } from "../services/cart.service";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";

export class CartController {
  private router: Router;
  private cartService: CartService;

  constructor() {
    this.router = Router();
    this.cartService = new CartService();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    /**
     * @swagger
     * /api/cart:
     *   get:
     *     summary: Get user's shopping cart
     *     tags: [Cart]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Cart retrieved successfully
     *         content:
     *           application/json:
     *             schema:
     *               allOf:
     *                 - $ref: '#/components/schemas/SuccessResponse'
     *                 - type: object
     *                   properties:
     *                     data:
     *                       $ref: '#/components/schemas/Cart'
     */
    this.router.get(
      "/",
      jwtAuthMiddleware(),
      this.getCart
    );
    
    /**
     * @swagger
     * /api/cart/items:
     *   post:
     *     summary: Add item to cart
     *     tags: [Cart]
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required:
     *               - productId
     *               - quantity
     *             properties:
     *               productId:
     *                 type: string
     *                 format: uuid
     *               variantId:
     *                 type: string
     *                 format: uuid
     *               quantity:
     *                 type: integer
     *                 minimum: 1
     *     responses:
     *       200:
     *         description: Item added to cart
     *       400:
     *         description: Validation error or insufficient stock
     */
    this.router.post(
      "/items",
      jwtAuthMiddleware(),
      validateDto(AddToCartDto),
      this.addToCart
    );
    this.router.patch(
      "/items/:id",
      jwtAuthMiddleware(),
      validateDto(UpdateCartItemDto, true),
      this.updateCartItem
    );
    this.router.delete(
      "/items/:id",
      jwtAuthMiddleware(),
      this.removeFromCart
    );
    this.router.post(
      "/items/:id/save-for-later",
      jwtAuthMiddleware(),
      validateDto(SaveForLaterDto),
      this.saveForLater
    );
    this.router.post(
      "/items/:id/move-to-wishlist",
      jwtAuthMiddleware(),
      validateDto(MoveToWishlistDto),
      this.moveToWishlist
    );
    this.router.delete(
      "/",
      jwtAuthMiddleware(),
      this.clearCart
    );
  }

  private getCart = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const cart = await this.cartService.getOrCreateCart(context.userId);
      res.json({ success: true, data: cart });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to load cart",
      });
    }
  };

  private addToCart = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as AddToCartDto;
      const item = await this.cartService.addToCart(dto, context);
      res.status(201).json({ success: true, data: item });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to add item to cart",
      });
    }
  };

  private updateCartItem = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as UpdateCartItemDto;
      const item = await this.cartService.updateCartItem(
        req.params.id,
        dto,
        context
      );
      res.json({ success: true, data: item });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to update cart item",
      });
    }
  };

  private removeFromCart = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      await this.cartService.removeFromCart(req.params.id, context);
      res.json({ success: true, message: "Item removed from cart" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to remove item from cart",
      });
    }
  };

  private saveForLater = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as SaveForLaterDto;
      const item = await this.cartService.saveForLater(
        req.params.id,
        dto,
        context
      );
      res.json({ success: true, data: item });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to update cart item",
      });
    }
  };

  private moveToWishlist = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as MoveToWishlistDto;
      const result = await this.cartService.moveToWishlist(
        req.params.id,
        dto,
        context
      );
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to move item to wishlist",
      });
    }
  };

  private clearCart = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      await this.cartService.clearCart(context);
      res.json({ success: true, message: "Cart cleared" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to clear cart",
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

