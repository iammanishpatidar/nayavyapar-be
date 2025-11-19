import {
  IsString,
  IsOptional,
  IsUUID,
  IsEmail,
  IsEnum,
  IsBoolean,
  MaxLength,
  MinLength,
} from "class-validator";
import { ShippingMethod, PaymentMethodType } from "@prisma/client";

export class GuestCheckoutDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(10)
  phone: string;

  @IsString()
  @MinLength(1)
  name: string;
}

export class CheckoutAddressDto {
  @IsString()
  @MinLength(1)
  line1: string;

  @IsOptional()
  @IsString()
  line2?: string;

  @IsString()
  @MinLength(1)
  city: string;

  @IsString()
  @MinLength(1)
  state: string;

  @IsString()
  @MinLength(5)
  @MaxLength(10)
  postalCode: string;

  @IsString()
  @MinLength(2)
  country: string;

  @IsOptional()
  @IsString()
  phone?: string;
}

export class CreateCheckoutDto {
  @IsOptional()
  @IsUUID()
  shippingAddressId?: string;

  @IsOptional()
  @IsUUID()
  billingAddressId?: string;

  @IsOptional()
  guestCheckout?: GuestCheckoutDto;

  @IsOptional()
  shippingAddress?: CheckoutAddressDto;

  @IsOptional()
  billingAddress?: CheckoutAddressDto;

  @IsOptional()
  @IsBoolean()
  useBillingAsShipping?: boolean;

  @IsOptional()
  @IsUUID()
  shippingMethodId?: string;

  @IsOptional()
  @IsString()
  promoCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class InitiatePaymentDto {
  @IsUUID()
  orderId: string;

  @IsEnum(PaymentMethodType)
  method: PaymentMethodType;

  @IsOptional()
  @IsUUID()
  paymentMethodId?: string;

  @IsOptional()
  @IsString()
  upiId?: string;

  @IsOptional()
  @IsString()
  cardToken?: string;

  @IsOptional()
  @IsString()
  emiTenure?: string;
}

export class VerifyPaymentDto {
  @IsUUID()
  orderId: string;

  @IsString()
  transactionId: string;

  @IsOptional()
  @IsString()
  paymentIntentId?: string;
}

