import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { validateDto } from "../../../utils/validation";
import {
  CreateWishlistDto,
  UpdateWishlistDto,
  AddToWishlistDto,
} from "../dto/wishlist.dto";
import { WishlistService } from "../services/wishlist.service";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";

export class WishlistController {
  private router: Router;
  private wishlistService: WishlistService;

  constructor() {
    this.router = Router();
    this.wishlistService = new WishlistService();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    this.router.get("/", jwtAuthMiddleware(), this.listWishlists);
    this.router.get("/:id", jwtAuthMiddleware(), this.getWishlist);
    this.router.post(
      "/",
      jwtAuthMiddleware(),
      validateDto(CreateWishlistDto),
      this.createWishlist
    );
    this.router.patch(
      "/:id",
      jwtAuthMiddleware(),
      validateDto(UpdateWishlistDto, true),
      this.updateWishlist
    );
    this.router.delete("/:id", jwtAuthMiddleware(), this.deleteWishlist);
    this.router.post(
      "/:id/items",
      jwtAuthMiddleware(),
      validateDto(AddToWishlistDto),
      this.addToWishlist
    );
    this.router.delete(
      "/items/:itemId",
      jwtAuthMiddleware(),
      this.removeFromWishlist
    );
  }

  private listWishlists = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const wishlists = await this.wishlistService.listWishlists(context);
      res.json({ success: true, data: wishlists });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to load wishlists",
      });
    }
  };

  private getWishlist = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const wishlist = await this.wishlistService.getWishlistById(
        req.params.id,
        context
      );
      res.json({ success: true, data: wishlist });
    } catch (error) {
      res.status(404).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Wishlist not found",
      });
    }
  };

  private createWishlist = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as CreateWishlistDto;
      const wishlist = await this.wishlistService.createWishlist(dto, context);
      res.status(201).json({ success: true, data: wishlist });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to create wishlist",
      });
    }
  };

  private updateWishlist = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as UpdateWishlistDto;
      const wishlist = await this.wishlistService.updateWishlist(
        req.params.id,
        dto,
        context
      );
      res.json({ success: true, data: wishlist });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to update wishlist",
      });
    }
  };

  private deleteWishlist = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      await this.wishlistService.deleteWishlist(req.params.id, context);
      res.json({ success: true, message: "Wishlist deleted" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to delete wishlist",
      });
    }
  };

  private addToWishlist = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as AddToWishlistDto;
      const item = await this.wishlistService.addToWishlist(
        req.params.id,
        dto,
        context
      );
      res.status(201).json({ success: true, data: item });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to add item to wishlist",
      });
    }
  };

  private removeFromWishlist = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      await this.wishlistService.removeFromWishlist(req.params.itemId, context);
      res.json({ success: true, message: "Item removed from wishlist" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to remove item from wishlist",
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

