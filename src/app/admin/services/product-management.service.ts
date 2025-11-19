import { ProductStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { BulkProductOperationDto } from "../dto/admin.dto";

export class ProductManagementService {
  async getAllProducts(filters: {
    status?: ProductStatus;
    sellerId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const pageSize =
      filters.pageSize && filters.pageSize > 0 ? filters.pageSize : 20;

    const where: any = {};

    if (filters.status) {
      where.status = filters.status;
    }

    if (filters.sellerId) {
      where.sellerId = filters.sellerId;
    }

    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search, mode: "insensitive" } },
        { sku: { contains: filters.search, mode: "insensitive" } },
        { description: { contains: filters.search, mode: "insensitive" } },
      ];
    }

    const [products, total] = await withDbErrorHandling(
      () =>
        prisma.$transaction([
          prisma.product.findMany({
            where,
            include: {
              seller: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
              category: {
                select: {
                  id: true,
                  name: true,
                },
              },
              inventory: true,
              _count: {
                select: {
                  orderItems: true,
                  reviews: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          prisma.product.count({ where }),
        ]),
      "Failed to load products"
    );

    return {
      items: products.map((product) => ({
        id: product.id,
        name: product.name,
        sku: product.sku,
        status: product.status,
        price: Number(product.price),
        seller: product.seller,
        category: product.category,
        inventory: product.inventory
          ? {
              quantity: product.inventory.quantity,
              reserved: product.inventory.reserved,
              available: product.inventory.quantity - product.inventory.reserved,
              status: product.inventory.status,
            }
          : null,
        stats: {
          orders: product._count.orderItems,
          reviews: product._count.reviews,
        },
        createdAt: product.createdAt,
      })),
      total,
      page,
      pageSize,
    };
  }

  async bulkProductOperation(dto: BulkProductOperationDto) {
    const result = await withDbErrorHandling(
      () =>
        prisma.$transaction(async (tx) => {
          if (dto.operation === "DELETE") {
            await tx.product.deleteMany({
              where: { id: { in: dto.productIds } },
            });
            return { deleted: dto.productIds.length };
          }

          const status =
            dto.operation === "PUBLISH"
              ? ProductStatus.PUBLISHED
              : ProductStatus.ARCHIVED;

          const updateResult = await tx.product.updateMany({
            where: { id: { in: dto.productIds } },
            data: { status },
          });

          return {
            updated: updateResult.count,
            status,
          };
        }),
      "Failed to perform bulk operation"
    );

    return result;
  }

  async getProductStats() {
    const [
      totalProducts,
      byStatus,
      lowStockProducts,
      topSellingProducts,
      recentProducts,
    ] = await withDbErrorHandling(
      () =>
        prisma.$transaction([
          prisma.product.count(),
          prisma.product.groupBy({
            by: ["status"],
            _count: true,
          }),
          prisma.product.findMany({
            where: {
              inventory: {
                OR: [
                  { status: "LOW_STOCK" },
                  { status: "OUT_OF_STOCK" },
                ],
              },
            },
            include: {
              inventory: true,
            },
            take: 20,
            orderBy: { createdAt: "desc" },
          }),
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
          prisma.product.findMany({
            orderBy: { createdAt: "desc" },
            take: 10,
            select: {
              id: true,
              name: true,
              status: true,
              createdAt: true,
            },
          }),
        ]),
      "Failed to load product statistics"
    );

    return {
      total: totalProducts,
      byStatus: byStatus.reduce(
        (acc, item) => {
          acc[item.status] = item._count;
          return acc;
        },
        {} as Record<ProductStatus, number>
      ),
      lowStock: lowStockProducts.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        available:
          (p.inventory?.quantity || 0) - (p.inventory?.reserved || 0),
        status: p.inventory?.status,
      })),
      topSelling: topSellingProducts.map((p) => ({
        id: p.id,
        name: p.name,
        price: Number(p.price),
        orderCount: p._count.orderItems,
      })),
      recent: recentProducts,
    };
  }
}

