import { Prisma } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import {
  CreateShippingMethodDto,
  CalculateShippingDto,
} from "../dto/shipping.dto";

export class ShippingService {
  async listShippingMethods() {
    const methods = await withDbErrorHandling(
      () =>
        prisma.shippingMethodData.findMany({
          where: { isActive: true },
          orderBy: { basePrice: "asc" },
        }),
      "Failed to load shipping methods"
    );

    return methods.map((method) => ({
      id: method.id,
      name: method.name,
      code: method.code,
      method: method.method,
      description: method.description,
      basePrice: Number(method.basePrice),
      perKgPrice: method.perKgPrice ? Number(method.perKgPrice) : null,
      estimatedDays: method.estimatedDays,
    }));
  }

  async getShippingMethodById(id: string) {
    const method = await withDbErrorHandling(
      () =>
        prisma.shippingMethodData.findUnique({
          where: { id },
        }),
      "Failed to load shipping method"
    );

    if (!method) {
      throw new Error("Shipping method not found");
    }

    return {
      id: method.id,
      name: method.name,
      code: method.code,
      method: method.method,
      description: method.description,
      basePrice: Number(method.basePrice),
      perKgPrice: method.perKgPrice ? Number(method.perKgPrice) : null,
      estimatedDays: method.estimatedDays,
    };
  }

  async calculateShipping(dto: CalculateShippingDto) {
    const method = await this.getShippingMethodById(dto.shippingMethodId);

    let totalPrice = method.basePrice;

    if (method.perKgPrice && dto.weight) {
      totalPrice += method.perKgPrice * dto.weight;
    }

    return {
      shippingMethodId: method.id,
      method: method.method,
      basePrice: method.basePrice,
      additionalPrice: method.perKgPrice && dto.weight
        ? method.perKgPrice * dto.weight
        : 0,
      totalPrice: Math.round(totalPrice * 100) / 100,
      estimatedDays: method.estimatedDays,
    };
  }

  async createShippingMethod(dto: CreateShippingMethodDto) {
    const method = await withDbErrorHandling(
      () =>
        prisma.shippingMethodData.create({
          data: {
            name: dto.name,
            code: dto.code,
            method: dto.method,
            description: dto.description,
            basePrice: new Prisma.Decimal(dto.basePrice),
            perKgPrice: dto.perKgPrice
              ? new Prisma.Decimal(dto.perKgPrice)
              : null,
            estimatedDays: dto.estimatedDays,
            isActive: dto.isActive ?? true,
          },
        }),
      "Failed to create shipping method"
    );

    return {
      id: method.id,
      name: method.name,
      code: method.code,
      method: method.method,
      basePrice: Number(method.basePrice),
      estimatedDays: method.estimatedDays,
    };
  }
}

