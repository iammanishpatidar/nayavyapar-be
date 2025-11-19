import { OrderStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { UpdateOrderStatusDto } from "../dto/order.dto";

export class OrderTrackingService {
  async getOrderTracking(orderId: string) {
    const order = await withDbErrorHandling(
      () =>
        prisma.order.findUnique({
          where: { id: orderId },
          include: {
            tracking: {
              orderBy: { createdAt: "desc" },
            },
            items: {
              include: {
                product: {
                  select: {
                    id: true,
                    name: true,
                    mainImageUrl: true,
                  },
                },
                variant: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
            shippingAddress: true,
            billingAddress: true,
            shippingMethodData: true,
            payments: {
              where: { status: "PAID" },
              take: 1,
            },
          },
        }),
      "Failed to load order"
    );

    if (!order) {
      throw new Error("Order not found");
    }

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      trackingNumber: order.trackingNumber,
      currentLocation: this.getCurrentLocation(order.tracking),
      estimatedDelivery: this.getEstimatedDelivery(
        order.dispatchedAt,
        order.shippingMethodData?.estimatedDays
      ),
      timeline: order.tracking.map((track) => ({
        status: track.status,
        description: track.description,
        location: track.location,
        timestamp: track.createdAt,
        metadata: track.metadata,
      })),
      items: order.items.map((item) => ({
        id: item.id,
        product: {
          id: item.product.id,
          name: item.product.name,
          image: item.product.mainImageUrl,
        },
        variant: item.variant
          ? {
              id: item.variant.id,
              name: item.variant.name,
            }
          : null,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        total: Number(item.total),
      })),
      shipping: {
        address: order.shippingAddress,
        method: order.shippingMethodData
          ? {
              name: order.shippingMethodData.name,
              estimatedDays: order.shippingMethodData.estimatedDays,
            }
          : null,
      },
      payment: order.payments[0]
        ? {
            method: order.payments[0].method,
            transactionId: order.payments[0].transactionId,
            amount: Number(order.payments[0].amount),
          }
        : null,
      totals: {
        subtotal: Number(order.subtotal),
        tax: Number(order.tax),
        shipping: Number(order.shipping),
        discount: Number(order.discount),
        total: Number(order.total),
      },
      dates: {
        ordered: order.createdAt,
        dispatched: order.dispatchedAt,
        delivered: order.deliveredAt,
      },
    };
  }

  async updateOrderStatus(
    orderId: string,
    dto: UpdateOrderStatusDto
  ) {
    const order = await prisma.order.findUnique({
      where: { id: orderId },
    });

    if (!order) {
      throw new Error("Order not found");
    }

    // Validate status transition
    this.validateStatusTransition(order.status, dto.status);

    const updated = await withDbErrorHandling(
      () =>
        prisma.$transaction(async (tx) => {
          // Create tracking entry
          await tx.orderTracking.create({
            data: {
              orderId,
              status: dto.status,
              location: dto.location,
              description:
                dto.description ||
                this.getStatusDescription(dto.status),
              metadata: {
                previousStatus: order.status,
              },
            },
          });

          // Update order
          const updateData: any = {
            status: dto.status,
          };

          if (dto.trackingNumber) {
            updateData.trackingNumber = dto.trackingNumber;
          }

          if (dto.status === OrderStatus.SHIPPED && !order.dispatchedAt) {
            updateData.dispatchedAt = new Date();
          }

          if (dto.status === OrderStatus.DELIVERED && !order.deliveredAt) {
            updateData.deliveredAt = new Date();
          }

          return tx.order.update({
            where: { id: orderId },
            data: updateData,
            include: {
              tracking: {
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
          });
        }),
      "Failed to update order status"
    );

    return {
      orderId: updated.id,
      orderNumber: updated.orderNumber,
      status: updated.status,
      latestTracking: updated.tracking[0],
    };
  }

  private validateStatusTransition(
    currentStatus: OrderStatus,
    newStatus: OrderStatus
  ) {
    const validTransitions: Record<OrderStatus, OrderStatus[]> = {
      PENDING: [OrderStatus.CONFIRMED, OrderStatus.CANCELLED],
      CONFIRMED: [OrderStatus.PROCESSING, OrderStatus.CANCELLED],
      PROCESSING: [OrderStatus.SHIPPED, OrderStatus.CANCELLED],
      SHIPPED: [OrderStatus.DELIVERED, OrderStatus.CANCELLED],
      DELIVERED: [],
      CANCELLED: [],
      RETURNED: [],
    };

    if (!validTransitions[currentStatus]?.includes(newStatus)) {
      throw new Error(
        `Invalid status transition from ${currentStatus} to ${newStatus}`
      );
    }
  }

  private getStatusDescription(status: OrderStatus): string {
    const descriptions: Record<OrderStatus, string> = {
      PENDING: "Order placed and awaiting confirmation",
      CONFIRMED: "Order confirmed and being prepared",
      PROCESSING: "Order is being processed",
      SHIPPED: "Order has been shipped",
      DELIVERED: "Order has been delivered",
      CANCELLED: "Order has been cancelled",
      RETURNED: "Order has been returned",
    };
    return descriptions[status] || "Status updated";
  }

  private getCurrentLocation(tracking: any[]): string | null {
    if (tracking.length === 0) return null;
    const latest = tracking[0];
    return latest.location || null;
  }

  private getEstimatedDelivery(
    dispatchedAt: Date | null,
    estimatedDays: number | null | undefined
  ): Date | null {
    if (!dispatchedAt || !estimatedDays) return null;
    const deliveryDate = new Date(dispatchedAt);
    deliveryDate.setDate(deliveryDate.getDate() + estimatedDays);
    return deliveryDate;
  }
}

