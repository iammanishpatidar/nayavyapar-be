import { Prisma, CartStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import {
  AddToCartDto,
  UpdateCartItemDto,
  SaveForLaterDto,
  MoveToWishlistDto,
} from "../dto/cart.dto";

export interface RequestContext {
  userId: string;
}

export class CartService {
  async getOrCreateCart(customerId: string) {
    let cart = await prisma.cart.findFirst({
      where: {
        customerId,
        status: CartStatus.ACTIVE,
      },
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
            { savedForLater: "asc" },
            { createdAt: "desc" },
          ],
        },
      },
    });

    if (!cart) {
      cart = await withDbErrorHandling(
        () =>
          prisma.cart.create({
            data: {
              customerId,
              status: CartStatus.ACTIVE,
            },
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
              },
            },
          }),
        "Failed to create cart"
      );
    }

    return this.formatCartResponse(cart);
  }

  async addToCart(dto: AddToCartDto, context: RequestContext) {
    const cart = await this.getOrCreateCart(context.userId);

    // Get product price
    const product = await prisma.product.findUnique({
      where: { id: dto.productId },
      select: { price: true, currency: true },
    });

    if (!product) {
      throw new Error("Product not found");
    }

    let unitPrice = product.price;
    if (dto.variantId) {
      const variant = await prisma.productVariant.findUnique({
        where: { id: dto.variantId },
        select: { price: true },
      });
      if (variant?.price) {
        unitPrice = variant.price;
      }
    }

    // Check if item already exists
    const existingItem = await prisma.cartItem.findUnique({
      where: {
        cartId_productId_variantId: {
          cartId: cart.id,
          productId: dto.productId,
          variantId: dto.variantId || null,
        } as any,
      },
    });

    let cartItem;
    if (existingItem) {
      // Update quantity
      cartItem = await withDbErrorHandling(
        () =>
          prisma.cartItem.update({
            where: { id: existingItem.id },
            data: {
              quantity: existingItem.quantity + dto.quantity,
              notes: dto.notes || existingItem.notes,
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
        "Failed to update cart item"
      );
    } else {
      // Create new item
      cartItem = await withDbErrorHandling(
        () =>
          prisma.cartItem.create({
          data: {
            cartId: cart.id,
            productId: dto.productId,
            variantId: dto.variantId ?? null,
            quantity: dto.quantity,
            unitPrice: new Prisma.Decimal(unitPrice),
            currency: product.currency,
            notes: dto.notes,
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
        "Failed to add item to cart"
      );
    }

    return this.formatCartItemResponse(cartItem);
  }

  async updateCartItem(
    itemId: string,
    dto: UpdateCartItemDto,
    context: RequestContext
  ) {
    const item = await prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { cart: true },
    });

    if (!item) {
      throw new Error("Cart item not found");
    }

    if (item.cart.customerId !== context.userId) {
      throw new Error("You can only update your own cart items");
    }

    const updated = await withDbErrorHandling(
      () =>
        prisma.cartItem.update({
          where: { id: itemId },
          data: {
            quantity: dto.quantity,
            notes: dto.notes,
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
      "Failed to update cart item"
    );

    return this.formatCartItemResponse(updated);
  }

  async removeFromCart(itemId: string, context: RequestContext) {
    const item = await prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { cart: true },
    });

    if (!item) {
      throw new Error("Cart item not found");
    }

    if (item.cart.customerId !== context.userId) {
      throw new Error("You can only remove items from your own cart");
    }

    await withDbErrorHandling(
      () => prisma.cartItem.delete({ where: { id: itemId } }),
      "Failed to remove cart item"
    );
  }

  async saveForLater(itemId: string, dto: SaveForLaterDto, context: RequestContext) {
    const item = await prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { cart: true },
    });

    if (!item) {
      throw new Error("Cart item not found");
    }

    if (item.cart.customerId !== context.userId) {
      throw new Error("You can only modify your own cart items");
    }

    const updated = await withDbErrorHandling(
      () =>
        prisma.cartItem.update({
          where: { id: itemId },
          data: { savedForLater: dto.savedForLater },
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
      "Failed to update cart item"
    );

    return this.formatCartItemResponse(updated);
  }

  async moveToWishlist(
    itemId: string,
    dto: MoveToWishlistDto,
    context: RequestContext
  ) {
    const item = await prisma.cartItem.findUnique({
      where: { id: itemId },
      include: { cart: true },
    });

    if (!item) {
      throw new Error("Cart item not found");
    }

    if (item.cart.customerId !== context.userId) {
      throw new Error("You can only move items from your own cart");
    }

    // Check if wishlist exists and belongs to user
    const wishlist = await prisma.wishlist.findUnique({
      where: { id: dto.wishlistId },
    });

    if (!wishlist || wishlist.customerId !== context.userId) {
      throw new Error("Wishlist not found");
    }

    // Check if item already in wishlist
    const existingWishlistItem = await prisma.wishlistItem.findUnique({
      where: {
        wishlistId_productId_variantId: {
          wishlistId: dto.wishlistId,
          productId: item.productId,
          variantId: item.variantId || null,
        } as any,
      },
    });

    if (existingWishlistItem) {
      throw new Error("Item already in wishlist");
    }

    // Add to wishlist
    await withDbErrorHandling(
      () =>
        prisma.wishlistItem.create({
          data: {
            wishlistId: dto.wishlistId,
            productId: item.productId,
            variantId: item.variantId,
            notes: item.notes,
          },
        }),
      "Failed to add item to wishlist"
    );

    // Remove from cart
    await withDbErrorHandling(
      () => prisma.cartItem.delete({ where: { id: itemId } }),
      "Failed to remove cart item"
    );

    return { success: true, message: "Item moved to wishlist" };
  }

  async clearCart(context: RequestContext) {
    const cart = await prisma.cart.findFirst({
      where: {
        customerId: context.userId,
        status: CartStatus.ACTIVE,
      },
    });

    if (cart) {
      await withDbErrorHandling(
        () => prisma.cartItem.deleteMany({ where: { cartId: cart.id } }),
        "Failed to clear cart"
      );
    }
  }

  private formatCartResponse(cart: any) {
    const activeItems = cart.items.filter((item: any) => !item.savedForLater);
    const savedItems = cart.items.filter((item: any) => item.savedForLater);

    const subtotal = activeItems.reduce(
      (sum: number, item: any) =>
        sum + Number(item.unitPrice) * item.quantity,
      0
    );

    return {
      id: cart.id,
      customerId: cart.customerId,
      status: cart.status,
      items: activeItems.map((item: any) => this.formatCartItemResponse(item)),
      savedForLater: savedItems.map((item: any) =>
        this.formatCartItemResponse(item)
      ),
      summary: {
        itemCount: activeItems.length,
        totalItems: activeItems.reduce(
          (sum: number, item: any) => sum + item.quantity,
          0
        ),
        subtotal: Math.round(subtotal * 100) / 100,
        currency: activeItems[0]?.currency || "INR",
      },
      createdAt: cart.createdAt,
      updatedAt: cart.updatedAt,
    };
  }

  private formatCartItemResponse(item: any) {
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
      quantity: item.quantity,
      unitPrice: Number(item.unitPrice),
      total: Number(item.unitPrice) * item.quantity,
      currency: item.currency,
      savedForLater: item.savedForLater,
      notes: item.notes,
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

