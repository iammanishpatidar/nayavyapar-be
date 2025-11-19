import {
  Prisma,
  PaymentProvider,
  PaymentMethodType,
  PaymentStatus,
  OrderStatus,
} from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import {
  InitiatePaymentDto,
  VerifyPaymentDto,
} from "../dto/checkout.dto";

/**
 * Payment Service
 * 
 * PCI Compliance Notes:
 * - Never store full card numbers or CVV
 * - Use tokenization (payment tokens from gateway)
 * - All sensitive data handled by payment gateway
 * - Card data never touches our servers
 * - Use HTTPS/TLS for all payment communications
 * - Implement proper logging without sensitive data
 */
export class PaymentService {
  async initiatePayment(dto: InitiatePaymentDto) {
    const order = await prisma.order.findUnique({
      where: { id: dto.orderId },
      include: {
        items: true,
        payments: {
          where: { status: PaymentStatus.PAID },
        },
      },
    });

    if (!order) {
      throw new Error("Order not found");
    }

    if (order.paymentStatus === PaymentStatus.PAID) {
      throw new Error("Order is already paid");
    }

    // Check if payment already exists
    const existingPayment = await prisma.payment.findFirst({
      where: {
        orderId: dto.orderId,
        status: { in: [PaymentStatus.PENDING, PaymentStatus.AUTHORIZED] },
      },
    });

    if (existingPayment) {
      throw new Error("Payment already initiated");
    }

    // Determine provider based on method
    const provider = this.getProviderForMethod(dto.method);

    // Create payment record
    const payment = await withDbErrorHandling(
      () =>
        prisma.payment.create({
          data: {
            orderId: dto.orderId,
            provider,
            method: dto.method,
            amount: order.total,
            currency: order.currency,
            status: PaymentStatus.PENDING,
            upiId: dto.upiId || null,
            cardLast4: dto.cardToken ? dto.cardToken.slice(-4) : null,
            emiTenure: dto.emiTenure ? parseInt(dto.emiTenure) : null,
            metadata: {
              paymentMethodId: dto.paymentMethodId,
              cardToken: dto.cardToken,
            } as Prisma.InputJsonValue,
          },
        }),
      "Failed to initiate payment"
    );

    // Generate payment intent/transaction ID based on provider
    const paymentData = await this.createPaymentIntent(
      order,
      payment,
      dto
    );

    return {
      paymentId: payment.id,
      orderId: order.id,
      orderNumber: order.orderNumber,
      amount: Number(order.total),
      currency: order.currency,
      method: dto.method,
      provider,
      ...paymentData,
    };
  }

  async verifyPayment(dto: VerifyPaymentDto) {
    const order = await prisma.order.findUnique({
      where: { id: dto.orderId },
      include: {
        payments: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!order) {
      throw new Error("Order not found");
    }

    const payment = order.payments[0];
    if (!payment) {
      throw new Error("Payment not found");
    }

    // Verify payment with provider (mock implementation)
    // In production, this would call the actual payment gateway API
    const isVerified = await this.verifyWithProvider(
      payment,
      dto.transactionId,
      dto.paymentIntentId
    );

    if (isVerified) {
      // Update payment and order status
      await withDbErrorHandling(
        () =>
          prisma.$transaction(async (tx) => {
            await tx.payment.update({
              where: { id: payment.id },
              data: {
                status: PaymentStatus.PAID,
                transactionId: dto.transactionId,
                paymentIntentId: dto.paymentIntentId || null,
              },
            });

            await tx.order.update({
              where: { id: order.id },
              data: {
                paymentStatus: PaymentStatus.PAID,
                status: OrderStatus.CONFIRMED,
              },
            });
          }),
        "Failed to verify payment"
      );

      return {
        success: true,
        orderId: order.id,
        orderNumber: order.orderNumber,
        message: "Payment successful! Your order has been confirmed.",
      };
    } else {
      await withDbErrorHandling(
        () =>
          prisma.payment.update({
            where: { id: payment.id },
            data: {
              status: PaymentStatus.FAILED,
              transactionId: dto.transactionId,
              failureReason: "Payment verification failed",
            },
          }),
        "Failed to update payment"
      );

      throw new Error("Payment verification failed");
    }
  }

  private getProviderForMethod(method: PaymentMethodType): PaymentProvider {
    switch (method) {
      case PaymentMethodType.UPI:
        return PaymentProvider.RAZORPAY; // Default UPI provider
      case PaymentMethodType.CARD:
        return PaymentProvider.RAZORPAY;
      case PaymentMethodType.NET_BANKING:
        return PaymentProvider.RAZORPAY;
      case PaymentMethodType.WALLET:
        return PaymentProvider.PAYTM;
      case PaymentMethodType.CASH_ON_DELIVERY:
        return PaymentProvider.CASH_ON_DELIVERY;
      default:
        return PaymentProvider.RAZORPAY;
    }
  }

  private async createPaymentIntent(
    order: any,
    payment: any,
    dto: InitiatePaymentDto
  ): Promise<{
    paymentIntentId?: string;
    transactionId?: string;
    redirectUrl?: string;
  }> {
    // Mock implementation - In production, integrate with actual payment gateway
    // This would call Razorpay/Stripe/Paytm APIs

    if (dto.method === PaymentMethodType.CASH_ON_DELIVERY) {
      return {
        transactionId: `COD-${Date.now()}`,
      };
    }

    // Generate mock payment intent ID
    const paymentIntentId = `pi_${Date.now()}_${Math.random()
      .toString(36)
      .substring(7)}`;

    return {
      paymentIntentId,
      transactionId: `txn_${Date.now()}`,
      redirectUrl: `/payment/redirect/${payment.id}`,
    };
  }

  private async verifyWithProvider(
    payment: any,
    transactionId: string,
    paymentIntentId?: string
  ): Promise<boolean> {
    // Mock implementation - In production, verify with actual payment gateway
    // This would call the payment provider's verification API

    // For demo purposes, accept all payments with valid transaction ID
    if (transactionId && transactionId.startsWith("txn_")) {
      return true;
    }

    if (payment.method === PaymentMethodType.CASH_ON_DELIVERY) {
      return true; // COD is always verified
    }

    return false;
  }

  async getPaymentMethods() {
    return [
      {
        type: PaymentMethodType.UPI,
        name: "UPI",
        providers: ["Google Pay", "PhonePe", "Paytm", "BHIM"],
        supported: true,
      },
      {
        type: PaymentMethodType.CARD,
        name: "Debit/Credit Card",
        providers: ["Visa", "Mastercard", "RuPay", "American Express"],
        supported: true,
        emiAvailable: true,
      },
      {
        type: PaymentMethodType.NET_BANKING,
        name: "Net Banking",
        providers: ["All Major Banks"],
        supported: true,
      },
      {
        type: PaymentMethodType.WALLET,
        name: "Digital Wallets",
        providers: ["Paytm", "PhonePe", "Amazon Pay"],
        supported: true,
      },
      {
        type: PaymentMethodType.CASH_ON_DELIVERY,
        name: "Cash on Delivery",
        providers: [],
        supported: true,
      },
    ];
  }
}

