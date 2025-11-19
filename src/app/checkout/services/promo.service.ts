import { Prisma, PromoCodeStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import {
  CreatePromoCodeDto,
  ValidatePromoCodeDto,
} from "../dto/promo.dto";

export class PromoCodeService {
  async validatePromoCode(dto: ValidatePromoCodeDto) {
    const promoCode = await withDbErrorHandling(
      () =>
        prisma.promoCode.findUnique({
          where: { code: dto.code },
        }),
      "Failed to validate promo code"
    );

    if (!promoCode) {
      throw new Error("Invalid promo code");
    }

    // Check status
    if (promoCode.status !== PromoCodeStatus.ACTIVE) {
      throw new Error("Promo code is not active");
    }

    // Check validity dates
    const now = new Date();
    if (promoCode.validFrom > now) {
      throw new Error("Promo code is not yet valid");
    }

    if (promoCode.validUntil && promoCode.validUntil < now) {
      throw new Error("Promo code has expired");
    }

    // Check usage limit
    if (
      promoCode.usageLimit &&
      promoCode.usedCount >= promoCode.usageLimit
    ) {
      throw new Error("Promo code usage limit reached");
    }

    // Check minimum order value
    if (
      promoCode.minOrderValue &&
      dto.orderValue < Number(promoCode.minOrderValue)
    ) {
      throw new Error(
        `Minimum order value of ${promoCode.minOrderValue} required`
      );
    }

    // Calculate discount
    let discount = 0;
    if (promoCode.type === "PERCENTAGE") {
      discount = (dto.orderValue * Number(promoCode.value)) / 100;
      if (promoCode.maxDiscount) {
        discount = Math.min(discount, Number(promoCode.maxDiscount));
      }
    } else if (promoCode.type === "FIXED_AMOUNT") {
      discount = Number(promoCode.value);
    } else if (promoCode.type === "FREE_SHIPPING") {
      // Free shipping discount will be applied separately
      discount = 0;
    }

    return {
      code: promoCode.code,
      name: promoCode.name,
      type: promoCode.type,
      discount: Math.round(discount * 100) / 100,
      freeShipping: promoCode.type === "FREE_SHIPPING",
    };
  }

  async applyPromoCode(orderId: string, code: string) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: { promoCode: true },
    });

    if (!order) {
      throw new Error("Order not found");
    }

    const validation = await this.validatePromoCode({
      code,
      orderValue: Number(order.subtotal),
    });

    // Update order with promo code
    const updated = await withDbErrorHandling(
      () =>
        prisma.$transaction(async (tx) => {
          // Increment usage count
          await tx.promoCode.update({
            where: { code },
            data: { usedCount: { increment: 1 } },
          });

          // Calculate discount
          let discount = validation.discount;
          if (validation.freeShipping) {
            discount = Number(order.shipping);
          }

          // Update order
          const updatedOrder = await tx.order.update({
            where: { id: orderId },
            data: {
              promoCodeId: (await tx.promoCode.findUnique({
                where: { code },
              }))!.id,
              discount: new Prisma.Decimal(discount),
              total: new Prisma.Decimal(
                Number(order.subtotal) +
                  Number(order.tax) +
                  Number(order.shipping) -
                  discount
              ),
            },
          });

          return updatedOrder;
        }),
      "Failed to apply promo code"
    );

    return {
      success: true,
      discount: validation.discount,
      freeShipping: validation.freeShipping,
      newTotal: Number(updated.total),
    };
  }

  async createPromoCode(dto: CreatePromoCodeDto) {
    const promoCode = await withDbErrorHandling(
      () =>
        prisma.promoCode.create({
          data: {
            code: dto.code.toUpperCase(),
            name: dto.name,
            description: dto.description,
            type: dto.type,
            value: new Prisma.Decimal(dto.value),
            minOrderValue: dto.minOrderValue
              ? new Prisma.Decimal(dto.minOrderValue)
              : null,
            maxDiscount: dto.maxDiscount
              ? new Prisma.Decimal(dto.maxDiscount)
              : null,
            usageLimit: dto.usageLimit,
            validFrom: new Date(dto.validFrom),
            validUntil: dto.validUntil ? new Date(dto.validUntil) : null,
            status: PromoCodeStatus.ACTIVE,
          },
        }),
      "Failed to create promo code"
    );

    return {
      id: promoCode.id,
      code: promoCode.code,
      name: promoCode.name,
      type: promoCode.type,
      value: Number(promoCode.value),
    };
  }
}

