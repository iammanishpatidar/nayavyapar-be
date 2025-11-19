import {
  IsEmail,
  IsEnum,
  IsNotEmpty,
  IsString,
  MinLength,
  MaxLength,
  Matches,
  IsOptional,
  IsPhoneNumber,
  IsIn,
} from "class-validator";
import { OAuthProvider, OtpChannel, OtpPurpose } from "@prisma/client";

export enum UserRole {
  ADMIN = "ADMIN",
  SELLER = "SELLER",
  CUSTOMER = "CUSTOMER",
}

export class RegisterDto {
  @IsNotEmpty({ message: "Name is required" })
  @IsString({ message: "Name must be a string" })
  @MinLength(2, { message: "Name must be at least 2 characters long" })
  @MaxLength(50, { message: "Name must not exceed 50 characters" })
  name: string;

  @IsNotEmpty({ message: "Email is required" })
  @IsEmail({}, { message: "Email must be a valid email address" })
  email: string;

  @IsOptional()
  @IsPhoneNumber("IN", { message: "Phone must be a valid number" })
  phone?: string;

  @IsNotEmpty({ message: "Password is required" })
  @IsString({ message: "Password must be a string" })
  @MinLength(8, { message: "Password must be at least 8 characters long" })
  @MaxLength(100, { message: "Password must not exceed 100 characters" })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message:
      "Password must contain at least one uppercase letter, one lowercase letter, and one number",
  })
  password: string;

  @IsOptional()
  @IsEnum(UserRole, { message: "Role must be ADMIN, SELLER, or CUSTOMER" })
  role?: UserRole;

  @IsOptional()
  @IsEnum(OtpChannel, {
    message: "Preferred MFA channel must be EMAIL or SMS",
  })
  preferredMfaChannel?: OtpChannel;
}

export class LoginDto {
  @IsNotEmpty({ message: "Email is required" })
  @IsEmail({}, { message: "Email must be a valid email address" })
  email: string;

  @IsNotEmpty({ message: "Password is required" })
  @IsString({ message: "Password must be a string" })
  password: string;
}

export class ChangePasswordDto {
  @IsNotEmpty({ message: "Current password is required" })
  @IsString({ message: "Current password must be a string" })
  currentPassword: string;

  @IsNotEmpty({ message: "New password is required" })
  @IsString({ message: "New password must be a string" })
  @MinLength(8, { message: "New password must be at least 8 characters long" })
  @MaxLength(100, { message: "New password must not exceed 100 characters" })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message:
      "New password must contain at least one uppercase letter, one lowercase letter, and one number",
  })
  newPassword: string;
}

export class ForgotPasswordDto {
  @IsNotEmpty({ message: "Email is required" })
  @IsEmail({}, { message: "Email must be a valid email address" })
  email: string;
}

export class ResetPasswordDto {
  @IsNotEmpty({ message: "Token is required" })
  @IsString({ message: "Token must be a string" })
  token: string;

  @IsNotEmpty({ message: "New password is required" })
  @IsString({ message: "New password must be a string" })
  @MinLength(8, { message: "New password must be at least 8 characters long" })
  @MaxLength(100, { message: "New password must not exceed 100 characters" })
  @Matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/, {
    message:
      "New password must contain at least one uppercase letter, one lowercase letter, and one number",
  })
  newPassword: string;
}

export class LoginWithPhoneDto {
  @IsNotEmpty({ message: "Phone is required" })
  @IsPhoneNumber("IN", { message: "Phone must be a valid phone number" })
  phone: string;

  @IsOptional()
  @IsString()
  credential?: string;

  @IsOptional()
  @IsIn(["password", "otp"])
  mode?: "password" | "otp";
}

export class SendOtpDto {
  @IsOptional()
  @IsEmail()
  email?: string;

  @IsOptional()
  @IsPhoneNumber("IN")
  phone?: string;

  @IsEnum(OtpChannel)
  channel: OtpChannel;

  @IsEnum(OtpPurpose)
  purpose: OtpPurpose;
}

export class VerifyOtpDto {
  @IsNotEmpty()
  @IsString()
  identifier: string;

  @IsNotEmpty()
  @IsString()
  code: string;

  @IsEnum(OtpChannel)
  channel: OtpChannel;

  @IsEnum(OtpPurpose)
  purpose: OtpPurpose;
}

export class SocialLoginDto {
  @IsEnum(OAuthProvider)
  provider: OAuthProvider;

  @IsNotEmpty()
  @IsString()
  idToken: string;
}

