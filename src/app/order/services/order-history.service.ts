import { OrderStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { OrderHistoryFiltersDto } from "../dto/order.dto";

export interface RequestContext {
  userId?: string;
  email?: string;
}

export class OrderHistoryService {
  async getOrderHistory(
    filters: OrderHistoryFiltersDto,
    context?: RequestContext
  ) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const pageSize =
      filters.pageSize && filters.pageSize > 0 ? filters.pageSize : 20;

    const where: any = {};

    // Filter by user (if context provided, otherwise admin can see all)
    if (context) {
      if (context.userId) {
        where.customerId = context.userId;
      } else if (context.email) {
        where.guestEmail = context.email;
      }
    }

    // Filter by status
    if (filters.status) {
      where.status = filters.status;
    }

    // Filter by date range
    if (filters.fromDate || filters.toDate) {
      where.createdAt = {};
      if (filters.fromDate) {
        where.createdAt.gte = new Date(filters.fromDate);
      }
      if (filters.toDate) {
        where.createdAt.lte = new Date(filters.toDate);
      }
    }

    const [orders, total] = await withDbErrorHandling(
      () =>
        prisma.$transaction([
          prisma.order.findMany({
            where,
            include: {
              items: {
                include: {
                  product: {
                    select: {
                      id: true,
                      name: true,
                      mainImageUrl: true,
                    },
                  },
                },
                take: 3,
              },
              payments: {
                where: { status: "PAID" },
                take: 1,
              },
              tracking: {
                orderBy: { createdAt: "desc" },
                take: 1,
              },
            },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          prisma.order.count({ where }),
        ]),
      "Failed to load order history"
    );

    return {
      items: orders.map((order) => ({
        id: order.id,
        orderNumber: order.orderNumber,
        status: order.status,
        paymentStatus: order.paymentStatus,
        total: Number(order.total),
        currency: order.currency,
        itemCount: order.items.length,
        items: order.items.map((item) => ({
          id: item.id,
          product: {
            id: item.product.id,
            name: item.product.name,
            image: item.product.mainImageUrl,
          },
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
        })),
        latestStatus: order.tracking[0]
          ? {
              status: order.tracking[0].status,
              description: order.tracking[0].description,
              timestamp: order.tracking[0].createdAt,
            }
          : null,
        payment: order.payments[0]
          ? {
              method: order.payments[0].method,
              transactionId: order.payments[0].transactionId,
            }
          : null,
        createdAt: order.createdAt,
        deliveredAt: order.deliveredAt,
      })),
      total,
      page,
      pageSize,
    };
  }

  async getOrderById(orderId: string, context: RequestContext) {
    const order = await withDbErrorHandling(
      () =>
        prisma.order.findUnique({
          where: { id: orderId },
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
            items: {
              include: {
                product: {
                  include: {
                    images: {
                      orderBy: { position: "asc" },
                      take: 1,
                    },
                  },
                },
                variant: true,
                seller: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                  },
                },
              },
            },
            shippingAddress: true,
            billingAddress: true,
            shippingMethodData: true,
            payments: {
              orderBy: { createdAt: "desc" },
            },
            tracking: {
              orderBy: { createdAt: "desc" },
            },
            promoCode: true,
            invoices: {
              orderBy: { createdAt: "desc" },
            },
          },
        }),
      "Failed to load order"
    );

    if (!order) {
      throw new Error("Order not found");
    }

    // Verify access
    if (context.userId && order.customerId !== context.userId) {
      throw new Error("You do not have permission to view this order");
    }

    if (
      context.email &&
      order.guestEmail &&
      order.guestEmail !== context.email
    ) {
      throw new Error("You do not have permission to view this order");
    }

    return {
      id: order.id,
      orderNumber: order.orderNumber,
      status: order.status,
      paymentStatus: order.paymentStatus,
      customer: order.customer
        ? {
            id: order.customer.id,
            name: order.customer.name,
            email: order.customer.email,
            phone: order.customer.phone,
          }
        : {
            email: order.guestEmail,
            phone: order.guestPhone,
          },
      items: order.items.map((item) => ({
        id: item.id,
        product: {
          id: item.product.id,
          name: item.product.name,
          image: item.product.images[0]?.url || item.product.mainImageUrl,
        },
        variant: item.variant
          ? {
              id: item.variant.id,
              name: item.variant.name,
            }
          : null,
        seller: item.seller,
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        total: Number(item.total),
        status: item.status,
      })),
      shipping: {
        address: order.shippingAddress,
        method: order.shippingMethodData
          ? {
              id: order.shippingMethodData.id,
              name: order.shippingMethodData.name,
              estimatedDays: order.shippingMethodData.estimatedDays,
            }
          : null,
        trackingNumber: order.trackingNumber,
      },
      billing: {
        address: order.billingAddress,
      },
      payments: order.payments.map((payment) => ({
        id: payment.id,
        provider: payment.provider,
        method: payment.method,
        status: payment.status,
        amount: Number(payment.amount),
        transactionId: payment.transactionId,
        createdAt: payment.createdAt,
      })),
      totals: {
        subtotal: Number(order.subtotal),
        tax: Number(order.tax),
        shipping: Number(order.shipping),
        discount: Number(order.discount),
        total: Number(order.total),
        currency: order.currency,
      },
      promoCode: order.promoCode
        ? {
            code: order.promoCode.code,
            name: order.promoCode.name,
            discount: Number(order.discount),
          }
        : null,
      tracking: order.tracking.map((track) => ({
        status: track.status,
        description: track.description,
        location: track.location,
        timestamp: track.createdAt,
      })),
      invoices: order.invoices.map((invoice) => ({
        id: invoice.id,
        invoiceNumber: invoice.invoiceNumber,
        type: invoice.type,
        pdfUrl: invoice.pdfUrl,
        createdAt: invoice.createdAt,
      })),
      dates: {
        ordered: order.createdAt,
        dispatched: order.dispatchedAt,
        delivered: order.deliveredAt,
        cancelled: order.cancelledAt,
      },
      cancellationReason: order.cancellationReason,
      notes: order.notes,
    };
  }
}

