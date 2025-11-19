import { Prisma, CartStatus, OrderStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import {
  CreateCheckoutDto,
  GuestCheckoutDto,
  CheckoutAddressDto,
} from "../dto/checkout.dto";
import { ShippingService } from "./shipping.service";
import { PromoCodeService } from "./promo.service";

export interface RequestContext {
  userId?: string;
}

export class CheckoutService {
  private shippingService: ShippingService;
  private promoCodeService: PromoCodeService;

  constructor() {
    this.shippingService = new ShippingService();
    this.promoCodeService = new PromoCodeService();
  }

  async createCheckout(dto: CreateCheckoutDto, context: RequestContext) {
    // Get or create cart
    let cart;
    if (context.userId) {
      cart = await prisma.cart.findFirst({
        where: {
          customerId: context.userId,
          status: CartStatus.ACTIVE,
        },
        include: {
          items: {
            where: { savedForLater: false },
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
        },
      });
    }

    if (!cart || cart.items.length === 0) {
      throw new Error("Cart is empty");
    }

    // Validate stock availability
    for (const item of cart.items) {
      const inventory = item.variant?.inventory || item.product.inventory;
      const availableQuantity =
        (inventory?.quantity || 0) - (inventory?.reserved || 0);

      if (availableQuantity < item.quantity) {
        throw new Error(
          `Insufficient stock for ${item.product.name}. Available: ${availableQuantity}, Requested: ${item.quantity}`
        );
      }
    }

    // Handle addresses
    let shippingAddressId = dto.shippingAddressId;
    let billingAddressId = dto.billingAddressId;

    if (!shippingAddressId && dto.shippingAddress) {
      const address = await this.createAddress(
        dto.shippingAddress,
        context.userId
      );
      shippingAddressId = address.id;
    }

    if (!billingAddressId) {
      if (dto.useBillingAsShipping && shippingAddressId) {
        billingAddressId = shippingAddressId;
      } else if (dto.billingAddress) {
        const address = await this.createAddress(
          dto.billingAddress,
          context.userId
        );
        billingAddressId = address.id;
      } else if (shippingAddressId) {
        billingAddressId = shippingAddressId;
      }
    }

    if (!shippingAddressId || !billingAddressId) {
      throw new Error("Shipping and billing addresses are required");
    }

    // Calculate totals
    const subtotal = cart.items.reduce(
      (sum, item) => sum + Number(item.unitPrice) * item.quantity,
      0
    );

    // Calculate shipping
    let shipping = 0;
    let shippingMethodId = dto.shippingMethodId;
    if (shippingMethodId) {
      const shippingCalc = await this.shippingService.calculateShipping({
        shippingMethodId,
      });
      shipping = shippingCalc.totalPrice;
    }

    // Calculate tax (18% GST for India)
    const tax = subtotal * 0.18;

    // Apply promo code if provided
    let discount = 0;
    let promoCodeId: string | null = null;
    let freeShipping = false;

    if (dto.promoCode) {
      try {
        const validation = await this.promoCodeService.validatePromoCode({
          code: dto.promoCode,
          orderValue: subtotal,
        });

        if (validation.type === "PERCENTAGE") {
          discount = validation.discount;
        } else if (validation.type === "FIXED_AMOUNT") {
          discount = validation.discount;
        } else if (validation.type === "FREE_SHIPPING") {
          freeShipping = true;
          discount = shipping;
        }

        const promoCode = await prisma.promoCode.findUnique({
          where: { code: dto.promoCode },
        });
        if (promoCode) {
          promoCodeId = promoCode.id;
        }
      } catch (error) {
        // Promo code validation failed, continue without it
      }
    }

    if (freeShipping) {
      shipping = 0;
    }

    const total = subtotal + tax + shipping - discount;

    // Generate order number
    const orderNumber = await this.generateOrderNumber();

    // Create order
    const order = await withDbErrorHandling(
      () =>
        prisma.$transaction(async (tx) => {
          // Create order
          const newOrder = await tx.order.create({
            data: {
              orderNumber,
              customerId: context.userId || null,
              guestEmail: dto.guestCheckout?.email || null,
              guestPhone: dto.guestCheckout?.phone || null,
              subtotal: new Prisma.Decimal(subtotal),
              tax: new Prisma.Decimal(tax),
              shipping: new Prisma.Decimal(shipping),
              discount: new Prisma.Decimal(discount),
              total: new Prisma.Decimal(total),
              shippingAddressId,
              billingAddressId,
              shippingMethodId,
              promoCodeId,
              notes: dto.notes,
              status: OrderStatus.PENDING,
              paymentStatus: PaymentStatus.PENDING,
            },
          });

          // Create order items and reserve inventory
          for (const item of cart.items) {
            await tx.orderItem.create({
              data: {
                orderId: newOrder.id,
                productId: item.productId,
                variantId: item.variantId,
                sellerId: item.product.sellerId,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                total: new Prisma.Decimal(
                  Number(item.unitPrice) * item.quantity
                ),
              },
            });

            // Reserve inventory
            if (item.variant?.inventory) {
              await tx.variantInventory.update({
                where: { id: item.variant.inventory.id },
                data: {
                  reserved: { increment: item.quantity },
                },
              });
            } else if (item.product.inventory) {
              await tx.inventory.update({
                where: { id: item.product.inventory.id },
                data: {
                  reserved: { increment: item.quantity },
                },
              });
            }
          }

          // Update cart status
          await tx.cart.update({
            where: { id: cart.id },
            data: { status: CartStatus.ORDERED },
          });

          // Increment promo code usage if applied
          if (promoCodeId) {
            await tx.promoCode.update({
              where: { id: promoCodeId },
              data: { usedCount: { increment: 1 } },
            });
          }

          return newOrder;
        }),
      "Failed to create order"
    );

    return {
      orderId: order.id,
      orderNumber: order.orderNumber,
      total: Number(order.total),
      currency: order.currency,
      status: order.status,
      paymentStatus: order.paymentStatus,
    };
  }

  private async createAddress(
    addressDto: CheckoutAddressDto,
    userId?: string
  ) {
    return await withDbErrorHandling(
      () =>
        prisma.address.create({
          data: {
            userId: userId || null,
            line1: addressDto.line1,
            line2: addressDto.line2,
            city: addressDto.city,
            state: addressDto.state,
            postalCode: addressDto.postalCode,
            country: addressDto.country,
            phone: addressDto.phone,
          },
        }),
      "Failed to create address"
    );
  }

  private async generateOrderNumber(): Promise<string> {
    const prefix = "ORD";
    const timestamp = Date.now().toString().slice(-8);
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    const orderNumber = `${prefix}-${timestamp}-${random}`;

    // Check if exists
    const exists = await prisma.order.findUnique({
      where: { orderNumber },
    });

    if (exists) {
      return this.generateOrderNumber();
    }

    return orderNumber;
  }

  async getCheckoutSummary(context: RequestContext) {
    let cart;
    if (context.userId) {
      cart = await prisma.cart.findFirst({
        where: {
          customerId: context.userId,
          status: CartStatus.ACTIVE,
        },
        include: {
          items: {
            where: { savedForLater: false },
          },
        },
      });
    }

    if (!cart || cart.items.length === 0) {
      throw new Error("Cart is empty");
    }

    const subtotal = cart.items.reduce(
      (sum, item) => sum + Number(item.unitPrice) * item.quantity,
      0
    );
    const tax = subtotal * 0.18;
    const shippingMethods = await this.shippingService.listShippingMethods();

    return {
      subtotal: Math.round(subtotal * 100) / 100,
      tax: Math.round(tax * 100) / 100,
      estimatedShipping: shippingMethods[0]?.basePrice || 0,
      shippingMethods,
    };
  }
}

