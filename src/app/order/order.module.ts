import { Router } from "express";
import { OrderController } from "./controllers/order.controller";

export class OrderModule {
  private orderController: OrderController;

  constructor() {
    this.orderController = new OrderController();
  }

  public getOrderRouter(): Router {
    return this.orderController.getRouter();
  }
}

export const orderModule = new OrderModule();

