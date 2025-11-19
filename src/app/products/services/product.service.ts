import {
  Prisma,
  ProductStatus,
  Role,
  StockStatus,
  SpecificationType,
} from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import {
  CreateProductDto,
  UpdateProductDto,
  UpdateProductStatusDto,
  ProductImageDto,
  ProductSpecificationDto,
  ProductVariantDto,
} from "../dto/product.dto";

export interface ProductFilters {
  search?: string;
  categoryId?: string;
  categoryIds?: string[];
  sellerId?: string;
  brandId?: string;
  brandName?: string;
  status?: ProductStatus;
  minPrice?: number;
  maxPrice?: number;
  minRating?: number;
  color?: string;
  size?: string;
  page?: number;
  pageSize?: number;
  sortBy?: "price_asc" | "price_desc" | "rating" | "newest" | "popular";
}

export interface RequestContext {
  userId: string;
  role: Role;
}

interface CategoryResolveOptions {
  categoryId?: string;
  categoryName?: string;
}

export class ProductService {
  private static defaultInclude = {
    category: true,
    categories: {
      include: { category: true },
    },
    images: true,
    specifications: true,
    variants: {
      include: {
        options: true,
        images: true,
        inventory: true,
      },
    },
    inventory: true,
  };

  async listProducts(filters: ProductFilters) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const pageSize =
      filters.pageSize && filters.pageSize > 0 ? filters.pageSize : 20;
    const where = this.buildWhereClause(filters);
    
    // Build orderBy clause
    const orderBy = this.buildOrderBy(filters.sortBy);
    
    const [items, total] = await withDbErrorHandling(
      () =>
        prisma.$transaction([
          prisma.product.findMany({
            where,
            include: {
              ...ProductService.defaultInclude,
              reviews: {
                where: { status: "APPROVED" },
                select: { rating: true },
              },
            },
            orderBy,
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          prisma.product.count({ where }),
        ]),
      "Failed to load products"
    );
    
    // Calculate average ratings and filter by minRating
    const productsWithRatings = items
      .map((product) => {
        const ratings = product.reviews.map((r: any) => r.rating);
        const avgRating =
          ratings.length > 0
            ? ratings.reduce((a: number, b: number) => a + b, 0) / ratings.length
            : 0;
        return { product, avgRating, reviewCount: ratings.length };
      })
      .filter((item) => !filters.minRating || item.avgRating >= filters.minRating);
    
    return {
      items: productsWithRatings.map((item) =>
        this.toResponseWithRating(item.product, item.avgRating, item.reviewCount)
      ),
      total: filters.minRating ? productsWithRatings.length : total,
      page,
      pageSize,
    };
  }
  
  private buildOrderBy(
    sortBy?: "price_asc" | "price_desc" | "rating" | "newest" | "popular"
  ): Prisma.ProductOrderByWithRelationInput | Prisma.ProductOrderByWithRelationInput[] {
    switch (sortBy) {
      case "price_asc":
        return { price: "asc" };
      case "price_desc":
        return { price: "desc" };
      case "newest":
        return { createdAt: "desc" };
      case "popular":
        return { createdAt: "desc" }; // Can be enhanced with order count
      default:
        return { createdAt: "desc" };
    }
  }

  async getProductById(id: string) {
    const product = await withDbErrorHandling(
      () =>
        prisma.product.findUnique({
          where: { id },
          include: {
            ...ProductService.defaultInclude,
            reviews: {
              where: { status: "APPROVED" },
              include: {
                customer: {
                  select: {
                    id: true,
                    name: true,
                    avatarUrl: true,
                  },
                },
              },
              orderBy: { createdAt: "desc" },
              take: 50,
            },
            questions: {
              where: { isPublic: true },
              include: {
                customer: {
                  select: {
                    id: true,
                    name: true,
                    avatarUrl: true,
                  },
                },
                answerer: {
                  select: {
                    id: true,
                    name: true,
                    avatarUrl: true,
                  },
                },
              },
              orderBy: { createdAt: "desc" },
              take: 20,
            },
          },
        }),
      "Failed to load product"
    );
    if (!product) {
      throw new Error("Product not found");
    }
    
    // Calculate rating statistics
    const ratings = product.reviews.map((r: any) => r.rating);
    const avgRating =
      ratings.length > 0
        ? ratings.reduce((a: number, b: number) => a + b, 0) / ratings.length
        : 0;
    const ratingDistribution = [1, 2, 3, 4, 5].map((star) => ({
      star,
      count: ratings.filter((r: number) => r === star).length,
    }));
    
    return this.toDetailedResponse(product, avgRating, ratings.length, ratingDistribution);
  }

  async createProduct(dto: CreateProductDto, context: RequestContext) {
    const sellerId =
      context.role === Role.SELLER
        ? context.userId
        : dto.sellerId ?? context.userId;
    if (!sellerId) {
      throw new Error("Seller ID is required to create a product");
    }
    const primaryCategoryId = await this.resolveCategoryId({
      categoryId: dto.categoryId,
      categoryName: dto.categoryName,
    });
    const additionalCategoryIds = (dto.categoryIds ?? []).filter(
      (categoryId) => categoryId && categoryId !== primaryCategoryId
    );
    const slug = await this.generateProductSlug(dto.name);
    const status = dto.status ?? ProductStatus.DRAFT;
    const product = await withDbErrorHandling(
      () =>
        prisma.product.create({
          data: {
            name: dto.name,
            description: dto.description,
            shortDescription: dto.shortDescription,
            sku: dto.sku,
            slug,
            price: new Prisma.Decimal(dto.price),
            currency: dto.currency ?? "INR",
            brandId: dto.brandId,
            brandName: dto.brandName,
            tags: dto.tags ?? [],
            attributes: this.toJsonValue(dto.attributes),
            status,
            sellerId,
            categoryId: primaryCategoryId ?? undefined,
            metadata: {
              source: "products-service",
            },
            mainImageUrl: dto.mainImageUrl,
            gallery: this.toJsonValue(dto.gallery),
            images: this.buildImageCreateInput(dto.images),
            specifications: this.buildSpecificationCreateInput(
              dto.specifications
            ),
            categories:
              additionalCategoryIds.length > 0
                ? {
                    create: additionalCategoryIds.map((categoryId) => ({
                      category: { connect: { id: categoryId } },
                    })),
                  }
                : undefined,
            variants: this.buildVariantCreateInput(dto.variants),
            inventory: {
              create: {
                quantity: dto.inventoryQuantity ?? 0,
                reserved: 0,
                safetyStock: dto.safetyStock ?? 0,
                status: this.determineStockStatus(
                  dto.inventoryQuantity ?? 0,
                  dto.safetyStock ?? 0
                ),
              },
            },
          },
          include: ProductService.defaultInclude,
        }),
      "Failed to create product"
    );
    return this.toResponse(product);
  }

  async updateProduct(
    productId: string,
    dto: UpdateProductDto,
    context: RequestContext
  ) {
    const existing = await withDbErrorHandling(
      () =>
        prisma.product.findUnique({
          where: { id: productId },
          include: { inventory: true },
        }),
      "Failed to load product"
    );
    if (!existing) {
      throw new Error("Product not found");
    }
    if (
      context.role !== Role.ADMIN &&
      context.userId !== existing.sellerId
    ) {
      throw new Error("You do not have permission to update this product");
    }
    const primaryCategoryId = await this.resolveCategoryId({
      categoryId: dto.categoryId,
      categoryName: dto.categoryName,
    });
    const additionalCategoryIds = (dto.categoryIds ?? []).filter(
      (categoryId) => categoryId && categoryId !== primaryCategoryId
    );
    const updated = await withDbErrorHandling(
      () =>
        prisma.$transaction(async (tx) => {
          await tx.product.update({
            where: { id: productId },
            data: {
              name: dto.name ?? existing.name,
              description: dto.description ?? existing.description,
              shortDescription:
                dto.shortDescription ?? existing.shortDescription,
              sku: dto.sku ?? existing.sku,
              price: dto.price
                ? new Prisma.Decimal(dto.price)
                : existing.price,
              currency: dto.currency ?? existing.currency,
              tags: dto.tags ?? existing.tags,
              attributes:
                dto.attributes !== undefined
                  ? this.toJsonValue(dto.attributes)
                  : this.toJsonValue(existing.attributes ?? undefined),
              categoryId: primaryCategoryId ?? existing.categoryId,
              status: dto.status ?? existing.status,
              brandId: dto.brandId ?? existing.brandId,
              brandName: dto.brandName ?? existing.brandName,
              mainImageUrl: dto.mainImageUrl ?? existing.mainImageUrl,
              gallery:
                dto.gallery !== undefined
                  ? this.toJsonValue(dto.gallery)
                  : this.toJsonValue(existing.gallery ?? undefined),
            },
          });
          if (dto.images) {
            await tx.productImage.deleteMany({ where: { productId } });
            if (dto.images.length > 0) {
              await tx.productImage.createMany({
                data: dto.images.map((image, index) => ({
                  productId,
                  url: image.url,
                  altText: image.altText,
                  isPrimary: image.isPrimary ?? index === 0,
                  position: image.position ?? index,
                })),
              });
            }
          }
          if (dto.specifications) {
            await tx.productSpecification.deleteMany({ where: { productId } });
            if (dto.specifications.length > 0) {
              await tx.productSpecification.createMany({
                data: dto.specifications.map((spec) => ({
                  productId,
                  name: spec.name,
                  value: spec.value,
                  unit: spec.unit,
                  type: spec.type ?? SpecificationType.TEXT,
                })),
              });
            }
          }
          if (dto.categoryIds || dto.categoryId || dto.categoryName) {
            await tx.productCategory.deleteMany({ where: { productId } });
            if (additionalCategoryIds.length > 0) {
              await tx.productCategory.createMany({
                data: additionalCategoryIds.map((categoryId) => ({
                  productId,
                  categoryId,
                })),
                skipDuplicates: true,
              });
            }
          }
          if (dto.variants) {
            await tx.variantInventory.deleteMany({
              where: { variant: { productId } },
            });
            await tx.productVariant.deleteMany({ where: { productId } });
            if (dto.variants.length > 0) {
              await Promise.all(
                dto.variants.map(async (variant) =>
                  tx.productVariant.create({
                    data: {
                      productId,
                      name: variant.name,
                      sku: variant.sku ?? (await this.generateVariantSku()),
                      price: variant.price
                        ? new Prisma.Decimal(variant.price)
                        : undefined,
                      currency: variant.currency,
                      attributes: this.toJsonValue(variant.attributes),
                      barcode: variant.barcode,
                      primaryImageUrl: variant.primaryImageUrl,
                      isDefault: variant.isDefault ?? false,
                      options: this.buildVariantOptionCreateInput(
                        variant.options
                      ),
                      images: this.buildVariantImageCreateInput(
                        variant.images
                      ),
                      inventory: this.buildVariantInventoryCreateInput(
                        variant.inventory
                      ),
                    },
                  })
                )
              );
            }
          }
          if (
            dto.inventoryQuantity !== undefined ||
            dto.safetyStock !== undefined
          ) {
            const quantity =
              dto.inventoryQuantity ?? existing.inventory?.quantity ?? 0;
            const safetyStock =
              dto.safetyStock ?? existing.inventory?.safetyStock ?? 0;
            if (existing.inventory) {
              await tx.inventory.update({
                where: { id: existing.inventory.id },
                data: {
                  quantity,
                  safetyStock,
                  status: this.determineStockStatus(quantity, safetyStock),
                },
              });
            } else {
              await tx.inventory.create({
                data: {
                  productId,
                  quantity,
                  safetyStock,
                  status: this.determineStockStatus(quantity, safetyStock),
                },
              });
            }
          }
          return tx.product.findUnique({
            where: { id: productId },
            include: ProductService.defaultInclude,
          });
        }),
      "Failed to update product"
    );
    if (!updated) {
      throw new Error("Product not found after update");
    }
    return this.toResponse(updated);
  }

  async updateProductStatus(
    productId: string,
    dto: UpdateProductStatusDto,
    context: RequestContext
  ) {
    const existing = await withDbErrorHandling(
      () => prisma.product.findUnique({ where: { id: productId } }),
      "Failed to load product"
    );
    if (!existing) {
      throw new Error("Product not found");
    }
    if (
      context.role === Role.SELLER &&
      existing.sellerId !== context.userId &&
      dto.status !== ProductStatus.DRAFT
    ) {
      throw new Error(
        "Sellers can only update their own products and must publish through approval"
      );
    }
    const product = await withDbErrorHandling(
      () =>
        prisma.product.update({
          where: { id: productId },
          data: { status: dto.status },
          include: ProductService.defaultInclude,
        }),
      "Failed to update product status"
    );
    return this.toResponse(product);
  }

  async deleteProduct(productId: string, context: RequestContext) {
    const existing = await withDbErrorHandling(
      () => prisma.product.findUnique({ where: { id: productId } }),
      "Failed to load product"
    );
    if (!existing) {
      throw new Error("Product not found");
    }
    if (
      context.role !== Role.ADMIN &&
      context.userId !== existing.sellerId
    ) {
      throw new Error("You do not have permission to delete this product");
    }
    await withDbErrorHandling(
      () => prisma.product.delete({ where: { id: productId } }),
      "Failed to delete product"
    );
  }

  private buildWhereClause(filters: ProductFilters): Prisma.ProductWhereInput {
    const conditions: Prisma.ProductWhereInput[] = [];
    const where: Prisma.ProductWhereInput = {};
    where.status =
      filters.status ??
      (filters.search ? undefined : ProductStatus.PUBLISHED);
    if (filters.categoryId) {
      conditions.push({ categoryId: filters.categoryId });
    }
    if (filters.categoryIds && filters.categoryIds.length > 0) {
      conditions.push({
        categories: {
          some: {
            categoryId: { in: filters.categoryIds },
          },
        },
      });
    }
    if (filters.sellerId) {
      conditions.push({ sellerId: filters.sellerId });
    }
    if (filters.brandId) {
      conditions.push({ brandId: filters.brandId });
    }
    if (filters.brandName) {
      conditions.push({
        brandName: {
          equals: filters.brandName,
          mode: "insensitive",
        },
      });
    }
    if (filters.search) {
      conditions.push({
        OR: [
          { name: { contains: filters.search, mode: "insensitive" } },
          {
            description: { contains: filters.search, mode: "insensitive" },
          },
          {
            shortDescription: {
              contains: filters.search,
              mode: "insensitive",
            },
          },
          { sku: { contains: filters.search, mode: "insensitive" } },
          { tags: { has: filters.search } },
          {
            brandName: { contains: filters.search, mode: "insensitive" },
          },
        ],
      });
    }
    
    // Price range filter
    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
      const priceCondition: Prisma.DecimalFilter = {};
      if (filters.minPrice !== undefined) {
        priceCondition.gte = new Prisma.Decimal(filters.minPrice);
      }
      if (filters.maxPrice !== undefined) {
        priceCondition.lte = new Prisma.Decimal(filters.maxPrice);
      }
      conditions.push({ price: priceCondition });
    }
    
    // Color filter (from attributes or variants)
    if (filters.color) {
      conditions.push({
        OR: [
          { attributes: { path: ["color"], equals: filters.color } },
          {
            variants: {
              some: {
                OR: [
                  { attributes: { path: ["color"], equals: filters.color } },
                  {
                    options: {
                      some: {
                        name: { equals: "color", mode: "insensitive" },
                        value: { equals: filters.color, mode: "insensitive" },
                      },
                    },
                  },
                ],
              },
            },
          },
        ],
      });
    }
    
    // Size filter (from variants)
    if (filters.size) {
      conditions.push({
        variants: {
          some: {
            OR: [
              { attributes: { path: ["size"], equals: filters.size } },
              {
                options: {
                  some: {
                    name: { equals: "size", mode: "insensitive" },
                    value: { equals: filters.size, mode: "insensitive" },
                  },
                },
              },
            ],
          },
        },
      });
    }
    
    if (conditions.length > 0) {
      where.AND = conditions;
    }
    return where;
  }

  private async resolveCategoryId(
    options: CategoryResolveOptions
  ): Promise<string | null> {
    if (options.categoryId) {
      return options.categoryId;
    }
    if (!options.categoryName) {
      return null;
    }
    const name = options.categoryName;
    const slug = await this.generateCategorySlug(name);
    const category = await withDbErrorHandling(
      () =>
        prisma.category.upsert({
          where: { slug },
          update: { name },
          create: {
            name,
            slug,
          },
        }),
      "Failed to upsert category"
    );
    return category.id;
  }

  private async generateProductSlug(name: string): Promise<string> {
    const base = this.slugify(name);
    const existing = await prisma.product.count({
      where: { slug: base },
    });
    if (existing === 0) {
      return base;
    }
    return `${base}-${Date.now()}`;
  }

  private async generateVariantSku(): Promise<string> {
    const candidate = Math.random()
      .toString(36)
      .substring(2, 10)
      .toUpperCase();
    const exists = await prisma.productVariant.count({
      where: { sku: candidate },
    });
    if (exists === 0) {
      return candidate;
    }
    return this.generateVariantSku();
  }

  private async generateCategorySlug(name: string): Promise<string> {
    const base = this.slugify(name);
    const existing = await prisma.category.count({
      where: { slug: base },
    });
    if (existing === 0) {
      return base;
    }
    return `${base}-${Date.now()}`;
  }

  private slugify(value: string): string {
    return value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");
  }

  private determineStockStatus(
    quantity: number,
    safetyStock: number
  ): StockStatus {
    if (quantity <= 0) return StockStatus.OUT_OF_STOCK;
    if (quantity <= safetyStock) return StockStatus.LOW_STOCK;
    return StockStatus.IN_STOCK;
  }

  private buildImageCreateInput(
    images?: ProductImageDto[]
  ): Prisma.ProductImageCreateNestedManyWithoutProductInput | undefined {
    if (!images || images.length === 0) {
      return undefined;
    }
    return {
      create: images.map((image, index) => ({
        url: image.url,
        altText: image.altText,
        isPrimary: image.isPrimary ?? index === 0,
        position: image.position ?? index,
      })),
    };
  }

  private buildSpecificationCreateInput(
    specs?: ProductSpecificationDto[]
  ):
    | Prisma.ProductSpecificationCreateNestedManyWithoutProductInput
    | undefined {
    if (!specs || specs.length === 0) {
      return undefined;
    }
    return {
      create: specs.map((spec) => ({
        name: spec.name,
        value: spec.value,
        unit: spec.unit,
        type: spec.type ?? SpecificationType.TEXT,
      })),
    };
  }

  private buildVariantOptionCreateInput(
    options?: ProductVariantDto["options"]
  ):
    | Prisma.ProductVariantOptionCreateNestedManyWithoutVariantInput
    | undefined {
    if (!options || options.length === 0) {
      return undefined;
    }
    return {
      create: options.map((option) => ({
        name: option.name,
        value: option.value,
      })),
    };
  }

  private buildVariantImageCreateInput(
    images?: ProductVariantDto["images"]
  ):
    | Prisma.ProductVariantImageCreateNestedManyWithoutVariantInput
    | undefined {
    if (!images || images.length === 0) {
      return undefined;
    }
    return {
      create: images.map((image, index) => ({
        url: image.url,
        altText: image.altText,
        position: image.position ?? index,
      })),
    };
  }

  private buildVariantInventoryCreateInput(
    inventory?: ProductVariantDto["inventory"]
  ):
    | Prisma.VariantInventoryCreateNestedOneWithoutVariantInput
    | undefined {
    if (!inventory) {
      return undefined;
    }
    const quantity = inventory.quantity ?? 0;
    const safetyStock = inventory.safetyStock ?? 0;
    return {
      create: {
        quantity,
        safetyStock,
        status: this.determineStockStatus(quantity, safetyStock),
      },
    };
  }

  private buildVariantCreateInput(
    variants?: ProductVariantDto[]
  ): Prisma.ProductVariantCreateNestedManyWithoutProductInput | undefined {
    if (!variants || variants.length === 0) {
      return undefined;
    }
    return {
      create: variants.map((variant) => ({
        name: variant.name,
        sku: variant.sku ?? variant.name,
        price: variant.price
          ? new Prisma.Decimal(variant.price)
          : undefined,
        currency: variant.currency,
        attributes: this.toJsonValue(variant.attributes),
        barcode: variant.barcode,
        primaryImageUrl: variant.primaryImageUrl,
        isDefault: variant.isDefault ?? false,
        options: this.buildVariantOptionCreateInput(variant.options),
        images: this.buildVariantImageCreateInput(variant.images),
        inventory: this.buildVariantInventoryCreateInput(variant.inventory),
      })),
    };
  }

  private toJsonValue(
    value: unknown
  ): Prisma.InputJsonValue | typeof Prisma.JsonNull | undefined {
    if (value === undefined) {
      return undefined;
    }
    if (value === null) {
      return Prisma.JsonNull;
    }
    return value as Prisma.InputJsonValue;
  }

  private toResponse(product: any) {
    const availableQuantity =
      product.inventory?.quantity - product.inventory?.reserved || 0;
    const isInStock = availableQuantity > 0;
    const stockStatus = product.inventory?.status || "OUT_OF_STOCK";

    return {
      id: product.id,
      name: product.name,
      description: product.description,
      shortDescription: product.shortDescription,
      sku: product.sku,
      slug: product.slug,
      price: Number(product.price),
      currency: product.currency,
      brandId: product.brandId,
      brandName: product.brandName,
      tags: product.tags,
      status: product.status,
      sellerId: product.sellerId,
      category: product.category
        ? {
            id: product.category.id,
            name: product.category.name,
            slug: product.category.slug,
          }
        : null,
      categories: product.categories?.map((pc: any) => ({
        id: pc.category.id,
        name: pc.category.name,
        slug: pc.category.slug,
      })),
      images: product.images,
      specifications: product.specifications,
      mainImageUrl: product.mainImageUrl,
      gallery: product.gallery,
      videoUrl: product.videoUrl,
      view360Url: product.view360Url,
      variants: product.variants?.map((variant: any) => ({
        ...variant,
        price: variant.price ? Number(variant.price) : null,
      })),
      inventory: product.inventory
        ? {
            quantity: product.inventory.quantity,
            reserved: product.inventory.reserved,
            available: availableQuantity,
            safetyStock: product.inventory.safetyStock,
            status: stockStatus,
            isInStock,
          }
        : null,
      stockAvailability: {
        isInStock,
        status: stockStatus,
        availableQuantity,
        lowStock: stockStatus === "LOW_STOCK",
      },
      attributes: product.attributes,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    };
  }

  private toResponseWithRating(product: any, avgRating: number, reviewCount: number) {
    return {
      ...this.toResponse(product),
      rating: {
        average: Math.round(avgRating * 10) / 10,
        count: reviewCount,
      },
    };
  }

  private toDetailedResponse(
    product: any,
    avgRating: number,
    reviewCount: number,
    ratingDistribution: Array<{ star: number; count: number }>
  ) {
    return {
      ...this.toResponse(product),
      rating: {
        average: Math.round(avgRating * 10) / 10,
        count: reviewCount,
        distribution: ratingDistribution,
      },
      reviews: product.reviews?.map((review: any) => ({
        id: review.id,
        rating: review.rating,
        title: review.title,
        comment: review.comment,
        customer: review.customer,
        createdAt: review.createdAt,
      })),
      questions: product.questions?.map((question: any) => ({
        id: question.id,
        question: question.question,
        answer: question.answer,
        customer: question.customer,
        answerer: question.answerer,
        answeredAt: question.answeredAt,
        createdAt: question.createdAt,
      })),
    };
  }
}

