import { Prisma, OrderStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import {
  UpdateOrderAddressDto,
  UpdateOrderItemQuantityDto,
} from "../dto/order.dto";
import { RequestContext } from "./order-history.service";

export class OrderModificationService {
  async updateOrderAddress(
    orderId: string,
    dto: UpdateOrderAddressDto,
    context: RequestContext
  ) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      throw new Error("Order not found");
    }

    // Verify access
    if (context.userId && order.customerId !== context.userId) {
      throw new Error("You can only modify your own orders");
    }

    // Check if order can be modified
    if (
      order.status === OrderStatus.SHIPPED ||
      order.status === OrderStatus.DELIVERED ||
      order.status === OrderStatus.CANCELLED
    ) {
      throw new Error(
        "Cannot modify order address after it has been shipped"
      );
    }

    const updated = await withDbErrorHandling(
      () =>
        prisma.$transaction(async (tx) => {
          // Create tracking entry
          await tx.orderTracking.create({
            data: {
              orderId: order.id,
              status: order.status,
              description: "Order address updated",
            },
          });

          // Update order
          return tx.order.update({
            where: { id: orderId },
            data: {
              shippingAddressId: dto.shippingAddressId,
              billingAddressId: dto.billingAddressId,
            },
            include: {
              shippingAddress: true,
              billingAddress: true,
            },
          });
        }),
      "Failed to update order address"
    );

    return {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      shippingAddress: updated.shippingAddress,
      billingAddress: updated.billingAddress,
      message: "Order address updated successfully",
    };
  }

  async updateOrderItemQuantity(
    orderId: string,
    dto: UpdateOrderItemQuantityDto,
    context: RequestContext
  ) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
          where: { id: dto.itemId },
          include: {
            product: {
              include: {
                inventory: true,
              },
            },
            variant: {
              include: {
                inventory: true,
              },
            },
          },
        },
      },
    });

    if (!order) {
      throw new Error("Order not found");
    }

    if (order.items.length === 0) {
      throw new Error("Order item not found");
    }

    // Verify access
    if (context.userId && order.customerId !== context.userId) {
      throw new Error("You can only modify your own orders");
    }

    // Check if order can be modified
    if (
      order.status === OrderStatus.SHIPPED ||
      order.status === OrderStatus.DELIVERED ||
      order.status === OrderStatus.CANCELLED
    ) {
      throw new Error(
        "Cannot modify order items after order has been shipped"
      );
    }

    const item = order.items[0];
    const quantityDiff = dto.quantity - item.quantity;

    // Check stock availability if increasing quantity
    if (quantityDiff > 0) {
      const inventory = item.variant?.inventory || item.product.inventory;
      const availableQuantity =
        (inventory?.quantity || 0) - (inventory?.reserved || 0);

      if (availableQuantity < quantityDiff) {
        throw new Error(
          `Insufficient stock. Available: ${availableQuantity}, Requested: ${quantityDiff}`
        );
      }
    }

    const updated = await withDbErrorHandling(
      () =>
        prisma.$transaction(async (tx) => {
          // Update inventory reservation
          const inventory = item.variant?.inventory || item.product.inventory;
          if (inventory) {
            if (item.variant?.inventory) {
              await tx.variantInventory.update({
                where: { id: inventory.id },
                data: {
                  reserved: { increment: quantityDiff },
                },
              });
            } else {
              await tx.inventory.update({
                where: { id: inventory.id },
                data: {
                  reserved: { increment: quantityDiff },
                },
              });
            }
          }

          // Update order item
          const newTotal = Number(item.unitPrice) * dto.quantity;
          const updatedItem = await tx.orderItem.update({
            where: { id: dto.itemId },
            data: {
              quantity: dto.quantity,
              total: new Prisma.Decimal(newTotal),
            },
          });

          // Recalculate order totals
          const allItems = await tx.orderItem.findMany({
            where: { orderId: order.id },
          });

          const subtotal = allItems.reduce(
            (sum, i) => sum + Number(i.total),
            0
          );
          const tax = subtotal * 0.18;
          const total = subtotal + tax + Number(order.shipping) - Number(order.discount);

          // Update order
          await tx.order.update({
            where: { id: order.id },
            data: {
              subtotal: new Prisma.Decimal(subtotal),
              tax: new Prisma.Decimal(tax),
              total: new Prisma.Decimal(total),
            },
          });

          // Create tracking entry
          await tx.orderTracking.create({
            data: {
              orderId: order.id,
              status: order.status,
              description: `Order item quantity updated from ${item.quantity} to ${dto.quantity}`,
            },
          });

          return updatedItem;
        }),
      "Failed to update order item quantity"
    );

    return {
      itemId: updated.id,
      quantity: updated.quantity,
      total: Number(updated.total),
      message: "Order item quantity updated successfully",
    };
  }
}

