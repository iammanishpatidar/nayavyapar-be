import { Prisma } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import {
  CreatePaymentMethodDto,
  UpdatePreferenceDto,
  UpdateProfileDto,
} from "../dto/user.dto";

export class UserService {
  async getProfile(userId: string) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        preferences: true,
        addresses: true,
        paymentMethods: true,
      },
    });

    return user;
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    return prisma.user.update({
      where: { id: userId },
      data: dto,
    });
  }

  async getPreferences(userId: string) {
    return prisma.userPreference.upsert({
      where: { userId },
      update: {},
      create: {
        userId,
      },
    });
  }

  async updatePreferences(userId: string, dto: UpdatePreferenceDto) {
    return prisma.userPreference.upsert({
      where: { userId },
      update: dto,
      create: {
        userId,
        ...dto,
      },
    });
  }

  async listPaymentMethods(userId: string) {
    return prisma.paymentMethod.findMany({
      where: { userId },
      orderBy: [
        { isDefault: "desc" },
        { createdAt: "desc" },
      ],
    });
  }

  async createPaymentMethod(userId: string, dto: CreatePaymentMethodDto) {
    if (dto.isDefault) {
      await prisma.paymentMethod.updateMany({
        where: { userId },
        data: { isDefault: false },
      });
    }

    return prisma.paymentMethod.create({
      data: {
        userId,
        ...dto,
        metadata: dto.metadata as Prisma.InputJsonValue | undefined,
      },
    });
  }

  async deletePaymentMethod(userId: string, paymentMethodId: string) {
    const paymentMethod = await prisma.paymentMethod.findFirst({
      where: { id: paymentMethodId, userId },
    });

    if (!paymentMethod) {
      throw new Error("Payment method not found");
    }

    await prisma.paymentMethod.delete({
      where: { id: paymentMethodId },
    });
  }
}

