import { Prisma, StockStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { UpdateInventoryDto } from "../dto/admin.dto";

export class InventoryManagementService {
  async updateInventory(dto: UpdateInventoryDto) {
    const result = await withDbErrorHandling(
      () =>
        prisma.$transaction(async (tx) => {
          if (dto.variantId) {
            // Update variant inventory
            const variantInventory = await tx.variantInventory.findUnique({
              where: { variantId: dto.variantId },
            });

            if (!variantInventory) {
              // Create if doesn't exist
              await tx.variantInventory.create({
                data: {
                  variantId: dto.variantId,
                  quantity: dto.quantity,
                  safetyStock: dto.safetyStock || 0,
                  status: this.determineStockStatus(
                    dto.quantity,
                    dto.safetyStock || 0
                  ),
                },
              });
            } else {
              await tx.variantInventory.update({
                where: { id: variantInventory.id },
                data: {
                  quantity: dto.quantity,
                  safetyStock: dto.safetyStock ?? variantInventory.safetyStock,
                  status: this.determineStockStatus(
                    dto.quantity,
                    dto.safetyStock ?? variantInventory.safetyStock
                  ),
                },
              });
            }
          } else {
            // Update product inventory
            const inventory = await tx.inventory.findUnique({
              where: { productId: dto.productId },
            });

            if (!inventory) {
              await tx.inventory.create({
                data: {
                  productId: dto.productId,
                  quantity: dto.quantity,
                  safetyStock: dto.safetyStock || 0,
                  status: this.determineStockStatus(
                    dto.quantity,
                    dto.safetyStock || 0
                  ),
                },
              });
            } else {
              await tx.inventory.update({
                where: { id: inventory.id },
                data: {
                  quantity: dto.quantity,
                  safetyStock: dto.safetyStock ?? inventory.safetyStock,
                  status: this.determineStockStatus(
                    dto.quantity,
                    dto.safetyStock ?? inventory.safetyStock
                  ),
                },
              });
            }
          }

          return { success: true };
        }),
      "Failed to update inventory"
    );

    return result;
  }

  async getInventoryReport() {
    const [lowStock, outOfStock, totalProducts, inventoryValue] =
      await withDbErrorHandling(
        () =>
          prisma.$transaction([
            prisma.product.findMany({
              where: {
                inventory: {
                  status: StockStatus.LOW_STOCK,
                },
              },
              include: {
                inventory: true,
              },
              take: 50,
            }),
            prisma.product.findMany({
              where: {
                inventory: {
                  status: StockStatus.OUT_OF_STOCK,
                },
              },
              include: {
                inventory: true,
              },
              take: 50,
            }),
            prisma.product.count({
              where: {
                inventory: {
                  isNot: null,
                },
              },
            }),
            prisma.product.findMany({
              where: {
                inventory: {
                  isNot: null,
                },
              },
              include: {
                inventory: {
                  select: {
                    quantity: true,
                  },
                },
              },
            }),
          ]),
        "Failed to load inventory report"
      );

    const totalValue = inventoryValue.reduce(
      (sum, product) =>
        sum +
        Number(product.price) *
          (product.inventory?.quantity || 0),
      0
    );

    return {
      lowStock: lowStock.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        available:
          (p.inventory?.quantity || 0) - (p.inventory?.reserved || 0),
        safetyStock: p.inventory?.safetyStock || 0,
      })),
      outOfStock: outOfStock.map((p) => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
      })),
      summary: {
        totalProducts,
        lowStockCount: lowStock.length,
        outOfStockCount: outOfStock.length,
        totalInventoryValue: Math.round(totalValue * 100) / 100,
      },
    };
  }

  private determineStockStatus(
    quantity: number,
    safetyStock: number
  ): StockStatus {
    if (quantity <= 0) return StockStatus.OUT_OF_STOCK;
    if (quantity <= safetyStock) return StockStatus.LOW_STOCK;
    return StockStatus.IN_STOCK;
  }
}

