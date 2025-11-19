import { OrderStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { CancelOrderDto } from "../dto/order.dto";
import { RequestContext } from "./order-history.service";

export class OrderCancellationService {
  async cancelOrder(
    orderId: string,
    dto: CancelOrderDto,
    context: RequestContext
  ) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
      include: {
        items: {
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
        payments: {
          where: { status: PaymentStatus.PAID },
        },
      },
    });

    if (!order) {
      throw new Error("Order not found");
    }

    // Verify access
    if (context.userId && order.customerId !== context.userId) {
      throw new Error("You can only cancel your own orders");
    }

    if (context.email && order.guestEmail !== context.email) {
      throw new Error("You can only cancel your own orders");
    }

    // Check if order can be cancelled
    if (order.status === OrderStatus.CANCELLED) {
      throw new Error("Order is already cancelled");
    }

    if (order.status === OrderStatus.DELIVERED) {
      throw new Error("Cannot cancel a delivered order");
    }

    if (order.status === OrderStatus.SHIPPED) {
      throw new Error(
        "Order has been shipped. Please contact support for cancellation."
      );
    }

    // Cancel order and release inventory
    const cancelled = await withDbErrorHandling(
      () =>
        prisma.$transaction(async (tx) => {
          // Create tracking entry
          await tx.orderTracking.create({
            data: {
              orderId: order.id,
              status: OrderStatus.CANCELLED,
              description: dto.reason || "Order cancelled by customer",
            },
          });

          // Release reserved inventory
          for (const item of order.items) {
            if (item.variant?.inventory) {
              await tx.variantInventory.update({
                where: { id: item.variant.inventory.id },
                data: {
                  reserved: { decrement: item.quantity },
                },
              });
            } else if (item.product.inventory) {
              await tx.inventory.update({
                where: { id: item.product.inventory.id },
                data: {
                  reserved: { decrement: item.quantity },
                },
              });
            }
          }

          // Update order status
          const updated = await tx.order.update({
            where: { id: order.id },
            data: {
              status: OrderStatus.CANCELLED,
              cancelledAt: new Date(),
              cancellationReason: dto.reason || "Cancelled by customer",
            },
          });

          // If payment was made, initiate refund
          if (order.payments.length > 0) {
            await tx.payment.create({
              data: {
                orderId: order.id,
                provider: order.payments[0].provider,
                method: order.payments[0].method,
                status: PaymentStatus.REFUNDED,
                amount: order.payments[0].amount,
                currency: order.currency,
                transactionId: `REFUND-${Date.now()}`,
                metadata: {
                  originalPaymentId: order.payments[0].id,
                  reason: "Order cancellation",
                },
              },
            });

            await tx.order.update({
              where: { id: order.id },
              data: {
                paymentStatus: PaymentStatus.REFUNDED,
              },
            });
          }

          return updated;
        }),
      "Failed to cancel order"
    );

    return {
      orderId: cancelled.id,
      orderNumber: cancelled.orderNumber,
      status: cancelled.status,
      cancelledAt: cancelled.cancelledAt,
      refundInitiated: order.payments.length > 0,
      message: "Order cancelled successfully",
    };
  }
}

