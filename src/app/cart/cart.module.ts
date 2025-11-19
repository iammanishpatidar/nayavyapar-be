import { Router } from "express";
import { CartController } from "./controllers/cart.controller";
import { WishlistController } from "./controllers/wishlist.controller";
import { ReminderController } from "./controllers/reminder.controller";

export class CartModule {
  private cartController: CartController;
  private wishlistController: WishlistController;
  private reminderController: ReminderController;

  constructor() {
    this.cartController = new CartController();
    this.wishlistController = new WishlistController();
    this.reminderController = new ReminderController();
  }

  public getCartRouter(): Router {
    return this.cartController.getRouter();
  }

  public getWishlistRouter(): Router {
    return this.wishlistController.getRouter();
  }

  public getReminderRouter(): Router {
    return this.reminderController.getRouter();
  }
}

export const cartModule = new CartModule();

