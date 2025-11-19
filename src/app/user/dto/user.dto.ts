import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { PaymentMethodType } from "@prisma/client";

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(50)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  avatarUrl?: string;

  @IsOptional()
  @IsString()
  @Length(10, 20)
  phone?: string;
}

export class UpdatePreferenceDto {
  @IsOptional()
  @IsString()
  language?: string;

  @IsOptional()
  @IsString()
  currency?: string;

  @IsOptional()
  @IsBoolean()
  marketingOptIn?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyOnOrderStatus?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyOnPromotions?: boolean;
}

export class CreatePaymentMethodDto {
  @IsEnum(PaymentMethodType)
  type: PaymentMethodType;

  @IsOptional()
  @IsString()
  provider?: string;

  @IsOptional()
  @IsString()
  @Length(2, 4)
  last4?: string;

  @IsOptional()
  @IsNumber()
  @Min(1)
  expiryMonth?: number;

  @IsOptional()
  @IsNumber()
  @Min(2024)
  expiryYear?: number;

  @IsOptional()
  @IsString()
  tokenReference?: string;

  @IsOptional()
  @IsBoolean()
  isDefault?: boolean;

  @IsOptional()
  metadata?: Record<string, unknown>;
}

