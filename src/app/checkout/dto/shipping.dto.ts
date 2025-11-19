import {
  IsString,
  IsOptional,
  IsUUID,
  IsNumber,
  IsEnum,
  IsBoolean,
  Min,
  MaxLength,
} from "class-validator";
import { Type } from "class-transformer";
import { ShippingMethod } from "@prisma/client";

export class CreateShippingMethodDto {
  @IsString()
  @MaxLength(100)
  name: string;

  @IsString()
  @MaxLength(50)
  code: string;

  @IsEnum(ShippingMethod)
  method: ShippingMethod;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  basePrice: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  perKgPrice?: number;

  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 0 })
  @Min(1)
  estimatedDays: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class CalculateShippingDto {
  @IsUUID()
  shippingMethodId: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  weight?: number;

  @IsOptional()
  @IsString()
  postalCode?: string;
}

