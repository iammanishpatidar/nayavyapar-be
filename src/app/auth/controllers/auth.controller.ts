import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { AuthService } from "../services/auth.service";
import { validateDto } from "../../../utils/validation";
import {
  RegisterDto,
  LoginDto,
  ChangePasswordDto,
  LoginWithPhoneDto,
  SendOtpDto,
  VerifyOtpDto,
  SocialLoginDto,
  ForgotPasswordDto,
  ResetPasswordDto,
} from "../dto/auth.dto";
import { jwtAuthMiddleware, AuthenticatedRequest } from "../guards/jwt-auth.guard";
import { adminOnly } from "../guards/roles.guard";

export class AuthController {
  private router: Router;
  private authService: AuthService;

  constructor(authService: AuthService) {
    this.router = Router();
    this.authService = authService;
    this.setupRoutes();
  }

  private setupRoutes() {
    // Public routes
    /**
     * @swagger
     * /api/auth/register:
     *   post:
     *     summary: Register a new user
     *     tags: [Auth]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             $ref: '#/components/schemas/RegisterDto'
     *     responses:
     *       201:
     *         description: User registered successfully
     *         content:
     *           application/json:
     *             schema:
     *               allOf:
     *                 - $ref: '#/components/schemas/SuccessResponse'
     *                 - type: object
     *                   properties:
     *                     data:
     *                       $ref: '#/components/schemas/AuthResponse'
     *       400:
     *         description: Validation error or user already exists
     *         content:
     *           application/json:
     *             schema:
     *               $ref: '#/components/schemas/Error'
     */
    this.router.post("/register", validateDto(RegisterDto), this.register.bind(this));
    this.router.post("/signup", validateDto(RegisterDto), this.register.bind(this));

    /**
     * @swagger
     * /api/auth/login:
     *   post:
     *     summary: Login user
     *     tags: [Auth]
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             $ref: '#/components/schemas/LoginDto'
     *     responses:
     *       200:
     *         description: Login successful
     *         content:
     *           application/json:
     *             schema:
     *               allOf:
     *                 - $ref: '#/components/schemas/SuccessResponse'
     *                 - type: object
     *                   properties:
     *                     data:
     *                       $ref: '#/components/schemas/AuthResponse'
     *       401:
     *         description: Invalid credentials
     *         content:
     *           application/json:
     *             schema:
     *               $ref: '#/components/schemas/Error'
     */
    this.router.post("/login", validateDto(LoginDto), this.login.bind(this));
    this.router.post(
      "/login/phone",
      validateDto(LoginWithPhoneDto),
      this.loginWithPhone.bind(this)
    );
    this.router.post(
      "/login/social",
      validateDto(SocialLoginDto),
      this.socialLogin.bind(this)
    );
    this.router.post(
      "/otp/send",
      validateDto(SendOtpDto),
      this.sendOtp.bind(this)
    );
    this.router.post(
      "/otp/verify",
      validateDto(VerifyOtpDto),
      this.verifyOtp.bind(this)
    );
    this.router.post(
      "/mfa/verify",
      validateDto(VerifyOtpDto),
      this.verifyMfa.bind(this)
    );
    this.router.post(
      "/forgot-password",
      validateDto(ForgotPasswordDto),
      this.forgotPassword.bind(this)
    );
    this.router.post(
      "/reset-password",
      validateDto(ResetPasswordDto),
      this.resetPassword.bind(this)
    );

    // Protected routes
    /**
     * @swagger
     * /api/auth/me:
     *   get:
     *     summary: Get current authenticated user
     *     tags: [Auth]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: Current user information
     *         content:
     *           application/json:
     *             schema:
     *               allOf:
     *                 - $ref: '#/components/schemas/SuccessResponse'
     *                 - type: object
     *                   properties:
     *                     data:
     *                       $ref: '#/components/schemas/User'
     *       401:
     *         description: Unauthorized - No token provided or invalid token
     *         content:
     *           application/json:
     *             schema:
     *               $ref: '#/components/schemas/Error'
     *       404:
     *         description: User not found
     *         content:
     *           application/json:
     *             schema:
     *               $ref: '#/components/schemas/Error'
     */
    this.router.get(
      "/me",
      jwtAuthMiddleware(),
      this.getCurrentUser.bind(this)
    );

    /**
     * @swagger
     * /api/auth/change-password:
     *   post:
     *     summary: Change user password
     *     tags: [Auth]
     *     security:
     *       - bearerAuth: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             $ref: '#/components/schemas/ChangePasswordDto'
     *     responses:
     *       200:
     *         description: Password changed successfully
     *         content:
     *           application/json:
     *             schema:
     *               $ref: '#/components/schemas/SuccessResponse'
     *       400:
     *         description: Invalid current password or validation error
     *         content:
     *           application/json:
     *             schema:
     *               $ref: '#/components/schemas/Error'
     *       401:
     *         description: Unauthorized
     *         content:
     *           application/json:
     *             schema:
     *               $ref: '#/components/schemas/Error'
     */
    this.router.post(
      "/change-password",
      jwtAuthMiddleware(),
      validateDto(ChangePasswordDto),
      this.changePassword.bind(this)
    );

    // Admin only routes
    /**
     * @swagger
     * /api/auth/users:
     *   get:
     *     summary: Get all users (Admin only)
     *     tags: [Auth]
     *     security:
     *       - bearerAuth: []
     *     responses:
     *       200:
     *         description: List of users
     *         content:
     *           application/json:
     *             schema:
     *               allOf:
     *                 - $ref: '#/components/schemas/SuccessResponse'
     *                 - type: object
     *                   properties:
     *                     data:
     *                       type: array
     *                       items:
     *                         $ref: '#/components/schemas/User'
     *       401:
     *         description: Unauthorized
     *         content:
     *           application/json:
     *             schema:
     *               $ref: '#/components/schemas/Error'
     *       403:
     *         description: Forbidden - Admin access required
     *         content:
     *           application/json:
     *             schema:
     *               $ref: '#/components/schemas/Error'
     */
    this.router.get(
      "/users",
      jwtAuthMiddleware(),
      adminOnly(),
      this.getAllUsers.bind(this)
    );
  }

  private async register(
    req: ExpressRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      const registerDto = req.body as RegisterDto;
      const result = await this.authService.register(registerDto);

      res.status(201).json({
        success: true,
        message: "User registered successfully",
        data: result,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error instanceof Error ? error.message : "Registration failed",
      });
    }
  }

  private async login(
    req: ExpressRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      const loginDto = req.body as LoginDto;
      const result = await this.authService.login(loginDto);

      res.status(200).json({
        success: true,
        message: "Login successful",
        data: result,
      });
    } catch (error) {
      res.status(401).json({
        success: false,
        message: error instanceof Error ? error.message : "Login failed",
      });
    }
  }

  private async loginWithPhone(
    req: ExpressRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      const dto = req.body as LoginWithPhoneDto;
      const result = await this.authService.loginWithPhone(dto);
      res.status(200).json({
        success: true,
        message: "Login processed",
        data: result,
      });
    } catch (error) {
      res.status(401).json({
        success: false,
        message: error instanceof Error ? error.message : "Phone login failed",
      });
    }
  }

  private async socialLogin(
    req: ExpressRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      const dto = req.body as SocialLoginDto;
      const result = await this.authService.socialLogin(dto);
      res.status(200).json({
        success: true,
        message: "Login successful",
        data: result,
      });
    } catch (error) {
      res.status(401).json({
        success: false,
        message: error instanceof Error ? error.message : "Social login failed",
      });
    }
  }

  private async sendOtp(
    req: ExpressRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      const dto = req.body as SendOtpDto;
      await this.authService.sendOtp(dto);
      res.status(200).json({
        success: true,
        message: "OTP sent",
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to send OTP",
      });
    }
  }

  private async verifyOtp(
    req: ExpressRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      const dto = req.body as VerifyOtpDto;
      const result = await this.authService.verifyOtp(dto);
      res.status(200).json({
        success: true,
        message: "OTP verified",
        data: result,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error instanceof Error ? error.message : "Invalid OTP",
      });
    }
  }

  private async verifyMfa(
    req: ExpressRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      const dto = req.body as VerifyOtpDto;
      const result = await this.authService.verifyMfa(dto);
      res.status(200).json({
        success: true,
        message: "MFA complete",
        data: result,
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error instanceof Error ? error.message : "MFA verification failed",
      });
    }
  }

  private async forgotPassword(
    req: ExpressRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      const dto = req.body as ForgotPasswordDto;
      await this.authService.forgotPassword(dto);
      res.status(200).json({
        success: true,
        message: "If the email exists we have sent reset instructions",
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to process request",
      });
    }
  }

  private async resetPassword(
    req: ExpressRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      const dto = req.body as ResetPasswordDto;
      await this.authService.resetPassword(dto);
      res.status(200).json({
        success: true,
        message: "Password updated",
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to reset password",
      });
    }
  }

  private async getCurrentUser(
    req: AuthenticatedRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: "User not authenticated",
        });
        return;
      }

      const user = await this.authService.getUserById(req.user.userId);
      if (!user) {
        res.status(404).json({
          success: false,
          message: "User not found",
        });
        return;
      }

      res.status(200).json({
        success: true,
        data: {
          id: user.id,
          name: user.name,
          email: user.email,
          role: user.role,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt,
        },
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to get user",
      });
    }
  }

  private async changePassword(
    req: AuthenticatedRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      if (!req.user) {
        res.status(401).json({
          success: false,
          message: "User not authenticated",
        });
        return;
      }

      const changePasswordDto = req.body as ChangePasswordDto;
      await this.authService.changePassword(
        req.user.userId,
        changePasswordDto
      );

      res.status(200).json({
        success: true,
        message: "Password changed successfully",
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to change password",
      });
    }
  }

  private async getAllUsers(
    req: AuthenticatedRequest,
    res: ExpressResponse
  ): Promise<void> {
    try {
      // Note: This endpoint would typically be in a separate UserController
      // For now, returning a placeholder response
      res.status(200).json({
        success: true,
        message: "Get all users endpoint - implement in UserService",
        data: [],
      });
    } catch (error) {
      res.status(500).json({
        success: false,
        message: error instanceof Error ? error.message : "Failed to get users",
      });
    }
  }

  public getRouter(): Router {
    return this.router;
  }
}

