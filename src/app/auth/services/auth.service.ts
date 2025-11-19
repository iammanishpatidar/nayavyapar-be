import * as bcrypt from "bcryptjs";
import * as jwt from "jsonwebtoken";
import crypto from "crypto";
import {
  Role,
  OtpChannel,
  OtpPurpose,
  OAuthProvider,
  User,
} from "@prisma/client";
import { OAuth2Client } from "google-auth-library";
import { AuthRepository } from "../repositories/auth.repository";
import { UserEntity } from "../entities/user.entity";
import { jwtConfig } from "../../../config/jwt.config";
import {
  RegisterDto,
  LoginDto,
  ChangePasswordDto,
  UserRole,
  LoginWithPhoneDto,
  SendOtpDto,
  VerifyOtpDto,
  SocialLoginDto,
  ForgotPasswordDto,
  ResetPasswordDto,
} from "../dto/auth.dto";
import { prisma } from "../../../lib/prisma";
import { OtpService } from "../../../lib/otp/otp.service";
import { NotificationService } from "../../../lib/notifications/notification.service";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  createdAt: Date;
  updatedAt: Date;
}

export interface AuthResponse {
  user: AuthUser;
  accessToken?: string;
  refreshToken?: string;
  mfaRequired?: boolean;
  mfaChannel?: OtpChannel | null;
  identifier?: string;
}

export class AuthService {
  private authRepository: AuthRepository;
  private otpService: OtpService;
  private notificationService: NotificationService;
  private googleClient?: OAuth2Client;

  constructor() {
    this.authRepository = new AuthRepository();
    this.otpService = new OtpService();
    this.notificationService = new NotificationService();
    if (process.env.GOOGLE_CLIENT_ID) {
      this.googleClient = new OAuth2Client(process.env.GOOGLE_CLIENT_ID);
    }
  }

  async register(registerDto: RegisterDto): Promise<AuthResponse> {
    const existingUser = await this.authRepository.findByEmail(registerDto.email);
    if (existingUser) {
      throw new Error("User with this email already exists");
    }

    if (registerDto.phone) {
      const existingPhoneUser = await this.authRepository.findByPhone(registerDto.phone);
      if (existingPhoneUser) {
        throw new Error("User with this phone already exists");
      }
    }

    const hashedPassword = await this.hashPassword(registerDto.password);

    const role =
      registerDto.role && Object.values(UserRole).includes(registerDto.role)
        ? (registerDto.role as Role)
        : Role.CUSTOMER;

    const user = await this.authRepository.create({
      name: registerDto.name,
      email: registerDto.email,
      password: hashedPassword,
      role,
      phone: registerDto.phone,
    });

    await this.authRepository.createUserPreferences(user.id);

    if (registerDto.preferredMfaChannel) {
      await this.authRepository.updateProfile(user.id, {
        preferredMfa: registerDto.preferredMfaChannel,
      });
    }

    await this.triggerEmailVerification(user);

    return this.buildAuthResponse(user);
  }

  async login(loginDto: LoginDto): Promise<AuthResponse> {
    const user = await this.authRepository.findByEmail(loginDto.email);
    if (!user) {
      throw new Error("Invalid email or password");
    }

    const isPasswordValid = await this.verifyPassword(
      loginDto.password,
      user.password
    );
    if (!isPasswordValid) {
      throw new Error("Invalid email or password");
    }

    return this.handleMfa(user);
  }

  async loginWithPhone(dto: LoginWithPhoneDto): Promise<AuthResponse> {
    const user = await this.authRepository.findByPhone(dto.phone);
    if (!user) {
      throw new Error("Invalid phone or credentials");
    }

    if (dto.mode === "otp") {
      await this.otpService.sendOtp({
        identifier: dto.phone,
        purpose: OtpPurpose.LOGIN,
        channel: OtpChannel.SMS,
        userId: user.id,
      });
      return {
        user: this.mapUser(user),
        mfaRequired: true,
        mfaChannel: OtpChannel.SMS,
        identifier: dto.phone,
      };
    }

    if (!dto.credential) {
      throw new Error("Password is required");
    }

    const isPasswordValid = await this.verifyPassword(dto.credential, user.password);
    if (!isPasswordValid) {
      throw new Error("Invalid phone or password");
    }

    return this.handleMfa(user);
  }

  async sendOtp(dto: SendOtpDto) {
    const identifier = dto.email ?? dto.phone;
    if (!identifier) {
      throw new Error("Email or phone is required");
    }

    if (dto.channel === OtpChannel.EMAIL && !dto.email) {
      throw new Error("Email is required for email OTP");
    }

    if (dto.channel === OtpChannel.SMS && !dto.phone) {
      throw new Error("Phone is required for SMS OTP");
    }

    await this.otpService.sendOtp({
      identifier,
      purpose: dto.purpose,
      channel: dto.channel,
    });
    return { sent: true };
  }

  async verifyOtp(dto: VerifyOtpDto): Promise<AuthResponse> {
    const record = await this.otpService.verifyOtp({
      identifier: dto.identifier,
      purpose: dto.purpose,
      channel: dto.channel,
      code: dto.code,
    });

    if (!record.userId) {
      throw new Error("OTP does not map to any user");
    }

    const user = await this.authRepository.findById(record.userId);
    if (!user) {
      throw new Error("User not found");
    }

    if (dto.purpose === OtpPurpose.EMAIL_VERIFICATION) {
      await this.authRepository.updateProfile(user.id, { isEmailVerified: true });
    } else if (dto.purpose === OtpPurpose.PHONE_VERIFICATION) {
      await this.authRepository.updateProfile(user.id, { isPhoneVerified: true });
    }

    return this.buildAuthResponse(user);
  }

  async socialLogin(dto: SocialLoginDto): Promise<AuthResponse> {
    let profile: { name: string; email: string; picture?: string; sub: string };

    if (dto.provider === OAuthProvider.GOOGLE) {
      profile = await this.verifyGoogleToken(dto.idToken);
    } else {
      profile = await this.verifyFacebookToken(dto.idToken);
    }

    const user = await this.authRepository.upsertOAuthAccount({
      provider: dto.provider,
      providerUserId: profile.sub,
      profile: {
        name: profile.name,
        email: profile.email,
        avatarUrl: profile.picture,
      },
    });

    return this.buildAuthResponse(user);
  }

  async changePassword(
    userId: string,
    changePasswordDto: ChangePasswordDto
  ): Promise<void> {
    const user = await this.authRepository.findById(userId);
    if (!user) {
      throw new Error("User not found");
    }

    const isPasswordValid = await this.verifyPassword(
      changePasswordDto.currentPassword,
      user.password
    );
    if (!isPasswordValid) {
      throw new Error("Current password is incorrect");
    }

    const hashedPassword = await this.hashPassword(changePasswordDto.newPassword);
    await this.authRepository.updatePassword(userId, hashedPassword);
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.authRepository.findByEmail(dto.email);
    if (!user) {
      return;
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = this.hash(rawToken);
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);

    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
      },
    });

    await this.notificationService.sendEmail({
      to: user.email,
      subject: "Reset your NaYaVyapar password",
      html: `<p>Use the following token to reset your password:</p><p><strong>${rawToken}</strong></p>`,
    });
  }

  async resetPassword(dto: ResetPasswordDto) {
    const tokenHash = this.hash(dto.token);
    const token = await prisma.passwordResetToken.findFirst({
      where: {
        tokenHash,
        usedAt: null,
        expiresAt: {
          gt: new Date(),
        },
      },
    });

    if (!token) {
      throw new Error("Invalid or expired reset token");
    }

    const hashedPassword = await this.hashPassword(dto.newPassword);
    await this.authRepository.updatePassword(token.userId, hashedPassword);

    await prisma.passwordResetToken.update({
      where: { id: token.id },
      data: { usedAt: new Date() },
    });
  }

  async validateToken(token: string): Promise<{ userId: string; role: Role }> {
    try {
      const decoded = jwt.verify(token, jwtConfig.secret) as {
        userId: string;
        role: string;
        iat?: number;
        exp?: number;
      };

      const validRoles: Role[] = [Role.ADMIN, Role.SELLER, Role.CUSTOMER];
      const role = validRoles.includes(decoded.role as Role)
        ? (decoded.role as Role)
        : Role.CUSTOMER;

      return {
        userId: decoded.userId,
        role,
      };
    } catch {
      throw new Error("Invalid or expired token");
    }
  }

  async getUserById(userId: string): Promise<UserEntity | null> {
    const user = await this.authRepository.findById(userId);
    if (!user) {
      return null;
    }
    return this.authRepository.mapToEntity(user);
  }

  async verifyMfa(dto: VerifyOtpDto): Promise<AuthResponse> {
    if (dto.purpose !== OtpPurpose.MFA && dto.purpose !== OtpPurpose.LOGIN) {
      throw new Error("Invalid MFA purpose");
    }

    const record = await this.otpService.verifyOtp({
      identifier: dto.identifier,
      purpose: dto.purpose,
      channel: dto.channel,
      code: dto.code,
    });

    if (!record.userId) {
      throw new Error("OTP does not map to any user");
    }

    const user = await this.authRepository.findById(record.userId);
    if (!user) {
      throw new Error("User not found");
    }

    return this.buildAuthResponse(user);
  }

  private async handleMfa(user: User): Promise<AuthResponse> {
    if (!user.mfaEnabled) {
      return this.buildAuthResponse(user);
    }

    const channel =
      user.preferredMfa ?? (user.phone ? OtpChannel.SMS : OtpChannel.EMAIL);
    const identifier = channel === OtpChannel.SMS ? user.phone : user.email;

    if (!identifier) {
      return this.buildAuthResponse(user);
    }

    await this.otpService.sendOtp({
      identifier,
      purpose: OtpPurpose.MFA,
      channel,
      userId: user.id,
    });

    return {
      user: this.mapUser(user),
      mfaRequired: true,
      mfaChannel: channel,
      identifier,
    };
  }

  private mapUser(user: User): AuthUser {
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }

  private buildAuthResponse(user: User): AuthResponse {
    return {
      user: this.mapUser(user),
      accessToken: this.generateAccessToken(user.id, user.role),
      refreshToken: this.generateRefreshToken(user.id),
    };
  }

  private async triggerEmailVerification(user: User) {
    await this.otpService.sendOtp({
      identifier: user.email,
      purpose: OtpPurpose.EMAIL_VERIFICATION,
      channel: OtpChannel.EMAIL,
      userId: user.id,
    });
  }

  private async hashPassword(password: string): Promise<string> {
    const saltRounds = 10;
    return bcrypt.hash(password, saltRounds);
  }

  private async verifyPassword(
    password: string,
    hashedPassword: string
  ): Promise<boolean> {
    if (!hashedPassword) {
      return false;
    }
    return bcrypt.compare(password, hashedPassword);
  }

  private generateAccessToken(userId: string, role: Role): string {
    return jwt.sign(
      { userId, role },
      this.getJwtSecret(),
      { expiresIn: jwtConfig.expiresIn } as jwt.SignOptions
    );
  }

  private generateRefreshToken(userId: string): string {
    return jwt.sign(
      { userId },
      this.getJwtSecret(),
      { expiresIn: jwtConfig.refreshExpiresIn } as jwt.SignOptions
    );
  }

  private getJwtSecret(): jwt.Secret {
    return jwtConfig.secret as jwt.Secret;
  }

  private hash(value: string) {
    return crypto.createHash("sha256").update(value).digest("hex");
  }

  private async verifyGoogleToken(idToken: string) {
    if (!this.googleClient) {
      throw new Error("Google OAuth is not configured");
    }

    const ticket = await this.googleClient.verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    });

    const payload = ticket.getPayload();
    if (!payload || !payload.email) {
      throw new Error("Unable to verify Google token");
    }

    return {
      name: payload.name ?? "Google User",
      email: payload.email,
      picture: payload.picture,
      sub: payload.sub!,
    };
  }

  private async verifyFacebookToken(accessToken: string) {
    const response = await fetch(
      `https://graph.facebook.com/me?fields=id,name,email,picture&access_token=${accessToken}`
    );

    if (!response.ok) {
      throw new Error("Invalid Facebook token");
    }

    const data = (await response.json()) as {
      id: string;
      name: string;
      email?: string;
      picture?: { data?: { url?: string } };
    };

    if (!data.email) {
      throw new Error("Facebook account must share email");
    }

    return {
      name: data.name,
      email: data.email,
      picture: data.picture?.data?.url,
      sub: data.id,
    };
  }
}

