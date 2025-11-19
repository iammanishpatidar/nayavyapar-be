import { Router } from "express";
import { AdminController } from "./controllers/admin.controller";

export class AdminModule {
  private adminController: AdminController;

  constructor() {
    this.adminController = new AdminController();
  }

  public getAdminRouter(): Router {
    return this.adminController.getRouter();
  }
}

export const adminModule = new AdminModule();

