import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { RequestContext } from "./cart.service";

export interface CreateCartReminderDto {
  cartId?: string;
  message?: string;
  scheduledAt: Date;
}

export interface CreateStockAlertDto {
  productId: string;
  variantId?: string;
  threshold?: number;
}

export class ReminderService {
  async createCartReminder(
    dto: CreateCartReminderDto,
    context: RequestContext
  ) {
    if (dto.cartId) {
      const cart = await prisma.cart.findUnique({
        where: { id: dto.cartId },
      });

      if (!cart || cart.customerId !== context.userId) {
        throw new Error("Cart not found");
      }
    }

    const reminder = await withDbErrorHandling(
      () =>
        prisma.cartReminder.create({
          data: {
            customerId: context.userId,
            cartId: dto.cartId,
            message:
              dto.message ||
              "You have items in your cart. Complete your purchase!",
            scheduledAt: dto.scheduledAt,
          },
        }),
      "Failed to create cart reminder"
    );

    return reminder;
  }

  async getCartReminders(context: RequestContext) {
    const reminders = await withDbErrorHandling(
      () =>
        prisma.cartReminder.findMany({
          where: {
            customerId: context.userId,
            isActive: true,
            scheduledAt: { gte: new Date() },
          },
          include: {
            cart: {
              include: {
                items: {
                  take: 3,
                  include: {
                    product: {
                      include: {
                        images: {
                          orderBy: { position: "asc" },
                          take: 1,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
          orderBy: { scheduledAt: "asc" },
        }),
      "Failed to load cart reminders"
    );

    return reminders;
  }

  async cancelCartReminder(reminderId: string, context: RequestContext) {
    const reminder = await prisma.cartReminder.findUnique({
      where: { id: reminderId },
    });

    if (!reminder || reminder.customerId !== context.userId) {
      throw new Error("Reminder not found");
    }

    await withDbErrorHandling(
      () =>
        prisma.cartReminder.update({
          where: { id: reminderId },
          data: { isActive: false },
        }),
      "Failed to cancel reminder"
    );
  }

  async createStockAlert(dto: CreateStockAlertDto, context: RequestContext) {
    // Check if alert already exists
    const existing = await prisma.stockAlert.findUnique({
      where: {
        customerId_productId_variantId: {
          customerId: context.userId,
          productId: dto.productId,
          variantId: dto.variantId || null,
        } as any,
      },
    });

    if (existing && existing.isActive) {
      throw new Error("Stock alert already exists for this product");
    }

    const alert = await withDbErrorHandling(
      () =>
        prisma.stockAlert.upsert({
          where: {
            customerId_productId_variantId: {
              customerId: context.userId,
              productId: dto.productId,
              variantId: dto.variantId || null,
            } as any,
          },
          update: {
            threshold: dto.threshold || 1,
            isActive: true,
            notifiedAt: null,
          },
          create: {
            customerId: context.userId,
            productId: dto.productId,
            variantId: dto.variantId || null,
            threshold: dto.threshold || 1,
          },
        }),
      "Failed to create stock alert"
    );

    return alert;
  }

  async getStockAlerts(context: RequestContext) {
    const alerts = await withDbErrorHandling(
      () =>
        prisma.stockAlert.findMany({
          where: {
            customerId: context.userId,
            isActive: true,
          },
          include: {
            product: {
              include: {
                images: {
                  orderBy: { position: "asc" },
                  take: 1,
                },
                inventory: true,
              },
            },
            variant: {
              include: {
                inventory: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        }),
      "Failed to load stock alerts"
    );

    return alerts.map((alert) => {
      const inventory = alert.variant?.inventory || alert.product.inventory;
      const availableQuantity =
        (inventory?.quantity || 0) - (inventory?.reserved || 0);
      const isInStock = availableQuantity >= alert.threshold;

      return {
        id: alert.id,
        productId: alert.productId,
        variantId: alert.variantId,
        product: {
          id: alert.product.id,
          name: alert.product.name,
          slug: alert.product.slug,
          image: alert.product.images[0]?.url || alert.product.mainImageUrl,
        },
        variant: alert.variant
          ? {
              id: alert.variant.id,
              name: alert.variant.name,
            }
          : null,
        threshold: alert.threshold,
        currentStock: availableQuantity,
        isInStock,
        notifiedAt: alert.notifiedAt,
        createdAt: alert.createdAt,
      };
    });
  }

  async removeStockAlert(alertId: string, context: RequestContext) {
    const alert = await prisma.stockAlert.findUnique({
      where: { id: alertId },
    });

    if (!alert || alert.customerId !== context.userId) {
      throw new Error("Stock alert not found");
    }

    await withDbErrorHandling(
      () =>
        prisma.stockAlert.update({
          where: { id: alertId },
          data: { isActive: false },
        }),
      "Failed to remove stock alert"
    );
  }
}

