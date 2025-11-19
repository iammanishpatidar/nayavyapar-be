import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { ProductService } from "./product.service";

export class ComparisonService {
  private productService: ProductService;

  constructor() {
    this.productService = new ProductService();
  }

  async compareProducts(productIds: string[]) {
    if (productIds.length < 2 || productIds.length > 5) {
      throw new Error("You can compare 2 to 5 products");
    }

    const products = await withDbErrorHandling(
      () =>
        prisma.product.findMany({
          where: {
            id: { in: productIds },
            status: "PUBLISHED",
          },
          include: {
            category: true,
            images: {
              orderBy: { position: "asc" },
              take: 1,
            },
            specifications: {
              orderBy: { name: "asc" },
            },
            inventory: true,
            reviews: {
              where: { status: "APPROVED" },
              select: { rating: true },
            },
          },
        }),
      "Failed to load products for comparison"
    );

    if (products.length !== productIds.length) {
      throw new Error("Some products were not found");
    }

    // Calculate ratings
    const productsWithRatings = products.map((product) => {
      const ratings = product.reviews.map((r) => r.rating);
      const avgRating =
        ratings.length > 0
          ? ratings.reduce((a, b) => a + b, 0) / ratings.length
          : 0;

      return {
        id: product.id,
        name: product.name,
        slug: product.slug,
        price: Number(product.price),
        currency: product.currency,
        brandName: product.brandName,
        category: product.category
          ? {
              id: product.category.id,
              name: product.category.name,
              slug: product.category.slug,
            }
          : null,
        mainImage: product.images[0]?.url || product.mainImageUrl,
        rating: {
          average: Math.round(avgRating * 10) / 10,
          count: ratings.length,
        },
        stockAvailability: {
          isInStock:
            (product.inventory?.quantity || 0) -
              (product.inventory?.reserved || 0) >
            0,
          status: product.inventory?.status || "OUT_OF_STOCK",
          availableQuantity:
            (product.inventory?.quantity || 0) -
            (product.inventory?.reserved || 0),
        },
        specifications: product.specifications.map((spec) => ({
          name: spec.name,
          value: spec.value,
          unit: spec.unit,
          type: spec.type,
        })),
      };
    });

    // Build comparison matrix
    const allSpecNames = new Set<string>();
    productsWithRatings.forEach((product) => {
      product.specifications.forEach((spec) => {
        allSpecNames.add(spec.name);
      });
    });

    const comparison = {
      products: productsWithRatings,
      specifications: Array.from(allSpecNames).map((specName) => {
        const values = productsWithRatings.map((product) => {
          const spec = product.specifications.find(
            (s) => s.name === specName
          );
          return spec ? { value: spec.value, unit: spec.unit } : null;
        });
        return {
          name: specName,
          values,
        };
      }),
      summary: {
        priceRange: {
          min: Math.min(...productsWithRatings.map((p) => p.price)),
          max: Math.max(...productsWithRatings.map((p) => p.price)),
        },
        ratingRange: {
          min: Math.min(...productsWithRatings.map((p) => p.rating.average)),
          max: Math.max(...productsWithRatings.map((p) => p.rating.average)),
        },
        inStockCount: productsWithRatings.filter(
          (p) => p.stockAvailability.isInStock
        ).length,
      },
    };

    return comparison;
  }
}

