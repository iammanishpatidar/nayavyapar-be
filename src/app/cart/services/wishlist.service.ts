import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import {
  CreateWishlistDto,
  UpdateWishlistDto,
  AddToWishlistDto,
} from "../dto/wishlist.dto";
import { RequestContext } from "./cart.service";

export class WishlistService {
  async listWishlists(context: RequestContext) {
    const wishlists = await withDbErrorHandling(
      () =>
        prisma.wishlist.findMany({
          where: { customerId: context.userId },
          include: {
            items: {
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
              orderBy: [
                { priority: "desc" },
                { createdAt: "desc" },
              ],
            },
            _count: {
              select: { items: true },
            },
          },
          orderBy: [
            { isDefault: "desc" },
            { createdAt: "desc" },
          ],
        }),
      "Failed to load wishlists"
    );

    return wishlists.map((wishlist) => this.formatWishlistResponse(wishlist));
  }

  async getWishlistById(wishlistId: string, context: RequestContext) {
    const wishlist = await withDbErrorHandling(
      () =>
        prisma.wishlist.findUnique({
          where: { id: wishlistId },
          include: {
            items: {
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
              orderBy: [
                { priority: "desc" },
                { createdAt: "desc" },
              ],
            },
          },
        }),
      "Failed to load wishlist"
    );

    if (!wishlist) {
      throw new Error("Wishlist not found");
    }

    if (wishlist.customerId !== context.userId && !wishlist.isPublic) {
      throw new Error("You do not have permission to view this wishlist");
    }

    return this.formatWishlistResponse(wishlist);
  }

  async createWishlist(dto: CreateWishlistDto, context: RequestContext) {
    // If this is the first wishlist, make it default
    const existingCount = await prisma.wishlist.count({
      where: { customerId: context.userId },
    });

    const wishlist = await withDbErrorHandling(
      () =>
        prisma.wishlist.create({
          data: {
            customerId: context.userId,
            name: dto.name,
            description: dto.description,
            isPublic: dto.isPublic ?? false,
            isDefault: existingCount === 0,
          },
          include: {
            items: true,
          },
        }),
      "Failed to create wishlist"
    );

    return this.formatWishlistResponse(wishlist);
  }

  async updateWishlist(
    wishlistId: string,
    dto: UpdateWishlistDto,
    context: RequestContext
  ) {
    const existing = await prisma.wishlist.findUnique({
      where: { id: wishlistId },
    });

    if (!existing) {
      throw new Error("Wishlist not found");
    }

    if (existing.customerId !== context.userId) {
      throw new Error("You can only update your own wishlists");
    }

    const wishlist = await withDbErrorHandling(
      () =>
        prisma.wishlist.update({
          where: { id: wishlistId },
          data: {
            name: dto.name,
            description: dto.description,
            isPublic: dto.isPublic,
          },
          include: {
            items: true,
          },
        }),
      "Failed to update wishlist"
    );

    return this.formatWishlistResponse(wishlist);
  }

  async deleteWishlist(wishlistId: string, context: RequestContext) {
    const existing = await prisma.wishlist.findUnique({
      where: { id: wishlistId },
    });

    if (!existing) {
      throw new Error("Wishlist not found");
    }

    if (existing.customerId !== context.userId) {
      throw new Error("You can only delete your own wishlists");
    }

    await withDbErrorHandling(
      () => prisma.wishlist.delete({ where: { id: wishlistId } }),
      "Failed to delete wishlist"
    );
  }

  async addToWishlist(
    wishlistId: string,
    dto: AddToWishlistDto,
    context: RequestContext
  ) {
    const wishlist = await prisma.wishlist.findUnique({
      where: { id: wishlistId },
    });

    if (!wishlist) {
      throw new Error("Wishlist not found");
    }

    if (wishlist.customerId !== context.userId) {
      throw new Error("You can only add items to your own wishlists");
    }

    // Check if item already exists
    const existing = await prisma.wishlistItem.findUnique({
      where: {
        wishlistId_productId_variantId: {
          wishlistId,
          productId: dto.productId,
          variantId: dto.variantId || null,
        } as any,
      },
    });

    if (existing) {
      throw new Error("Item already in wishlist");
    }

    const item = await withDbErrorHandling(
      () =>
        prisma.wishlistItem.create({
          data: {
            wishlistId,
            productId: dto.productId,
            variantId: dto.variantId ?? null,
            notes: dto.notes,
            priority: dto.priority || 0,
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
        }),
      "Failed to add item to wishlist"
    );

    return this.formatWishlistItemResponse(item);
  }

  async removeFromWishlist(itemId: string, context: RequestContext) {
    const item = await prisma.wishlistItem.findUnique({
      where: { id: itemId },
      include: { wishlist: true },
    });

    if (!item) {
      throw new Error("Wishlist item not found");
    }

    if (item.wishlist.customerId !== context.userId) {
      throw new Error("You can only remove items from your own wishlists");
    }

    await withDbErrorHandling(
      () => prisma.wishlistItem.delete({ where: { id: itemId } }),
      "Failed to remove wishlist item"
    );
  }

  private formatWishlistResponse(wishlist: any) {
    return {
      id: wishlist.id,
      name: wishlist.name,
      description: wishlist.description,
      isDefault: wishlist.isDefault,
      isPublic: wishlist.isPublic,
      itemCount: wishlist._count?.items || wishlist.items?.length || 0,
      items: wishlist.items?.map((item: any) =>
        this.formatWishlistItemResponse(item)
      ) || [],
      createdAt: wishlist.createdAt,
      updatedAt: wishlist.updatedAt,
    };
  }

  private formatWishlistItemResponse(item: any) {
    const inventory = item.variant?.inventory || item.product.inventory;
    const availableQuantity =
      (inventory?.quantity || 0) - (inventory?.reserved || 0);

    return {
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      product: {
        id: item.product.id,
        name: item.product.name,
        slug: item.product.slug,
        image: item.product.images[0]?.url || item.product.mainImageUrl,
        price: Number(item.product.price),
      },
      variant: item.variant
        ? {
            id: item.variant.id,
            name: item.variant.name,
            price: item.variant.price ? Number(item.variant.price) : null,
          }
        : null,
      notes: item.notes,
      priority: item.priority,
      stockAvailability: {
        isInStock: availableQuantity > 0,
        availableQuantity,
        status: inventory?.status || "OUT_OF_STOCK",
      },
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
    };
  }
}

