import { Router } from "express";
import { AuthController } from "./controllers/auth.controller";
import { AuthService } from "./services/auth.service";
import { AuthRepository } from "./repositories/auth.repository";

export class AuthModule {
  private authController: AuthController;
  private authService: AuthService;
  private authRepository: AuthRepository;
  private router: Router;

  constructor() {
    this.authRepository = new AuthRepository();
    this.authService = new AuthService();
    this.authController = new AuthController(this.authService);
    this.router = this.authController.getRouter();
  }

  public getRouter(): Router {
    return this.router;
  }

  public getAuthService(): AuthService {
    return this.authService;
  }

  public getAuthRepository(): AuthRepository {
    return this.authRepository;
  }
}

export const authModule = new AuthModule();

