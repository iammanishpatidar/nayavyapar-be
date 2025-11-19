import { Prisma, OrderStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { AnalyticsFiltersDto } from "../dto/admin.dto";

export class AnalyticsService {
  async getDashboardData(filters?: AnalyticsFiltersDto) {
    const dateFilter = this.buildDateFilter(filters);

    const [salesData, orderStats, productStats, userStats, topProducts, topCustomers] =
      await withDbErrorHandling(
        async () => {
          return await prisma.$transaction([
            // Sales data
            prisma.order.findMany({
              where: {
                ...dateFilter,
                paymentStatus: PaymentStatus.PAID,
              },
              select: {
                total: true,
                createdAt: true,
                items: {
                  select: {
                    quantity: true,
                  },
                },
              },
            }),
            // Order statistics
            prisma.order.groupBy({
              by: ["status"],
              where: dateFilter,
              _count: true,
              _sum: {
                total: true,
              },
              orderBy: {
                status: "asc",
              },
            }),
            // Product statistics
            prisma.product.groupBy({
              by: ["status"],
              _count: true,
              orderBy: {
                status: "asc",
              },
            }),
            // User statistics
            prisma.user.groupBy({
              by: ["role"],
              _count: true,
              orderBy: {
                role: "asc",
              },
            }),
            // Top products
            prisma.product.findMany({
              include: {
                _count: {
                  select: {
                    orderItems: true,
                  },
                },
              },
              orderBy: {
                orderItems: {
                  _count: "desc",
                },
              },
              take: 10,
            }),
            // Top customers
            prisma.user.findMany({
              where: {
                customerOrders: {
                  some: dateFilter,
                },
              },
              include: {
                _count: {
                  select: {
                    customerOrders: true,
                  },
                },
              },
              orderBy: {
                customerOrders: {
                  _count: "desc",
                },
              },
              take: 10,
            }),
          ]);
        },
        "Failed to load dashboard data"
      );

    // Calculate totals
    const totalRevenue = salesData.reduce(
      (sum: number, order: any) => sum + Number(order.total),
      0
    );
    const totalOrders = salesData.length;
    const totalItems = salesData.reduce(
      (sum: number, order: any) =>
        sum + order.items.reduce((itemSum: number, item: any) => itemSum + item.quantity, 0),
      0
    );

    // Group sales by period
    const salesByPeriod = this.groupSalesByPeriod(salesData, filters?.groupBy);

    // Get revenue by date
    const revenueData = await this.getRevenueByDate(filters);

    return {
      overview: {
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        totalOrders,
        totalItems,
        averageOrderValue:
          totalOrders > 0
            ? Math.round((totalRevenue / totalOrders) * 100) / 100
            : 0,
      },
      orders: {
        byStatus: orderStats.reduce(
          (acc: Record<OrderStatus, { count: number; revenue: number }>, item: any) => {
            acc[item.status as OrderStatus] = {
              count: item._count,
              revenue: Number(item._sum.total || 0),
            };
            return acc;
          },
          {} as Record<OrderStatus, { count: number; revenue: number }>
        ),
      },
      products: {
        byStatus: productStats.reduce(
          (acc: Record<string, number>, item: any) => {
            acc[item.status] = item._count;
            return acc;
          },
          {} as Record<string, number>
        ),
      },
      users: {
        byRole: userStats.reduce(
          (acc: Record<string, number>, item: any) => {
            acc[item.role] = item._count;
            return acc;
          },
          {} as Record<string, number>
        ),
      },
      revenue: revenueData || [],
      salesByPeriod,
      topProducts: topProducts.map((p: any) => ({
        id: p.id,
        name: p.name,
        price: Number(p.price),
        orderCount: p._count.orderItems,
      })),
      topCustomers: topCustomers.map((c: any) => ({
        id: c.id,
        name: c.name,
        email: c.email,
        orderCount: c._count.customerOrders,
      })),
    };
  }

  async getSalesReport(filters?: AnalyticsFiltersDto) {
    const dateFilter = this.buildDateFilter(filters);

    const [orders, summary] = await withDbErrorHandling(
      () =>
        prisma.$transaction([
          prisma.order.findMany({
            where: {
              ...dateFilter,
              paymentStatus: PaymentStatus.PAID,
            },
            include: {
              items: {
                include: {
                  product: {
                    select: {
                      id: true,
                      name: true,
                      sku: true,
                    },
                  },
                },
              },
              customer: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
          }),
          prisma.order.aggregate({
            where: {
              ...dateFilter,
              paymentStatus: PaymentStatus.PAID,
            },
            _sum: {
              total: true,
              subtotal: true,
              tax: true,
              shipping: true,
              discount: true,
            },
            _count: true,
          }),
        ]),
      "Failed to load sales report"
    );

    return {
      orders: orders.map((order) => ({
        orderNumber: order.orderNumber,
        customer: order.customer,
        items: order.items.map((item) => ({
          product: item.product,
          quantity: item.quantity,
          unitPrice: Number(item.unitPrice),
          total: Number(item.total),
        })),
        totals: {
          subtotal: Number(order.subtotal),
          tax: Number(order.tax),
          shipping: Number(order.shipping),
          discount: Number(order.discount),
          total: Number(order.total),
        },
        createdAt: order.createdAt,
      })),
      summary: {
        totalOrders: summary._count,
        totalRevenue: Number(summary._sum.total || 0),
        totalSubtotal: Number(summary._sum.subtotal || 0),
        totalTax: Number(summary._sum.tax || 0),
        totalShipping: Number(summary._sum.shipping || 0),
        totalDiscount: Number(summary._sum.discount || 0),
      },
    };
  }

  private buildDateFilter(filters?: AnalyticsFiltersDto) {
    const dateFilter: any = {};

    if (filters?.fromDate || filters?.toDate) {
      dateFilter.createdAt = {};
      if (filters.fromDate) {
        dateFilter.createdAt.gte = new Date(filters.fromDate);
      }
      if (filters.toDate) {
        dateFilter.createdAt.lte = new Date(filters.toDate);
      }
    }

    return dateFilter;
  }

  private async getRevenueByDate(filters?: AnalyticsFiltersDto) {
    const dateFilter = this.buildDateFilter(filters);

    const orders = await prisma.order.findMany({
      where: {
        ...dateFilter,
        paymentStatus: PaymentStatus.PAID,
      },
      select: {
        total: true,
        createdAt: true,
      },
    });

    return this.groupRevenueByDate(orders, filters?.groupBy);
  }

  private groupSalesByPeriod(
    orders: any[],
    groupBy?: "day" | "week" | "month"
  ) {
    const grouped: Record<string, { revenue: number; orders: number }> = {};

    orders.forEach((order) => {
      const date = new Date(order.createdAt);
      let key: string;

      if (groupBy === "day") {
        key = date.toISOString().split("T")[0];
      } else if (groupBy === "week") {
        const weekStart = new Date(date);
        weekStart.setDate(date.getDate() - date.getDay());
        key = weekStart.toISOString().split("T")[0];
      } else if (groupBy === "month") {
        const month = String(date.getMonth() + 1).padStart(2, "0");
        key = `${date.getFullYear()}-${month}`;
      } else {
        key = date.toISOString().split("T")[0];
      }

      if (!grouped[key]) {
        grouped[key] = { revenue: 0, orders: 0 };
      }

      grouped[key].revenue += Number(order.total);
      grouped[key].orders += 1;
    });

    return Object.entries(grouped)
      .map(([date, data]) => ({
        date,
        revenue: Math.round(data.revenue * 100) / 100,
        orders: data.orders,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  private groupRevenueByDate(
    orders: any[],
    groupBy?: "day" | "week" | "month"
  ) {
    return this.groupSalesByPeriod(orders, groupBy);
  }
}

