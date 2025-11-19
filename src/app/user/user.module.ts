import { Router } from "express";
import { UserController } from "./controllers/user.controller";
import { UserService } from "./services/user.service";

export class UserModule {
  private router: Router;
  private controller: UserController;
  private service: UserService;

  constructor() {
    this.service = new UserService();
    this.controller = new UserController(this.service);
    this.router = this.controller.getRouter();
  }

  public getRouter() {
    return this.router;
  }
}

export const userModule = new UserModule();

