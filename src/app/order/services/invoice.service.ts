import { Prisma } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";

export class InvoiceService {
  async generateInvoice(orderId: string) {
    const order = await prisma.order.findUnique({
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
              select: {
                id: true,
                name: true,
                sku: true,
              },
            },
            variant: {
              select: {
                id: true,
                name: true,
                sku: true,
              },
            },
            seller: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        shippingAddress: true,
        billingAddress: true,
        payments: {
          where: { status: "PAID" },
          take: 1,
        },
        invoices: {
          orderBy: { createdAt: "desc" },
          take: 1,
        },
      },
    });

    if (!order) {
      throw new Error("Order not found");
    }

    // Check if invoice already exists
    if (order.invoices.length > 0) {
      return {
        invoiceId: order.invoices[0].id,
        invoiceNumber: order.invoices[0].invoiceNumber,
        pdfUrl: order.invoices[0].pdfUrl,
        message: "Invoice already generated",
      };
    }

    // Generate invoice number
    const invoiceNumber = await this.generateInvoiceNumber();

    // Generate invoice
    const invoice = await withDbErrorHandling(
      () =>
        prisma.$transaction(async (tx) => {
          // Create invoice record
          const newInvoice = await tx.invoice.create({
            data: {
              orderId: order.id,
              invoiceNumber,
              type: "TAX_INVOICE",
              gstin: order.gstin || null,
              placeOfSupply:
                order.shippingAddress?.state || "Not specified",
            },
          });

          // Update order with invoice number
          await tx.order.update({
            where: { id: order.id },
            data: { invoiceNumber },
          });

          // Generate PDF URL (mock - in production, generate actual PDF)
          const pdfUrl = `/api/invoices/${newInvoice.id}/download`;

          // Update invoice with PDF URL
          const updatedInvoice = await tx.invoice.update({
            where: { id: newInvoice.id },
            data: { pdfUrl },
          });

          return updatedInvoice;
        }),
      "Failed to generate invoice"
    );

    // Build invoice data
    const invoiceData = {
      invoiceNumber: invoice.invoiceNumber,
      invoiceDate: invoice.createdAt,
      orderNumber: order.orderNumber,
      orderDate: order.createdAt,
      customer: order.customer
        ? {
            name: order.customer.name,
            email: order.customer.email,
            phone: order.customer.phone,
          }
        : {
            email: order.guestEmail,
            phone: order.guestPhone,
          },
      billingAddress: order.billingAddress,
      shippingAddress: order.shippingAddress,
      items: order.items.map((item) => ({
        productName: item.product.name,
        variantName: item.variant?.name,
        sku: item.variant?.sku || item.product.sku,
        hsnCode: "N/A", // Should be added to product model
        quantity: item.quantity,
        unitPrice: Number(item.unitPrice),
        total: Number(item.total),
        taxRate: 18, // 18% GST
        taxAmount: (Number(item.total) * 18) / 118,
        taxableAmount: Number(item.total) - (Number(item.total) * 18) / 118,
      })),
      totals: {
        subtotal: Number(order.subtotal),
        tax: Number(order.tax),
        shipping: Number(order.shipping),
        discount: Number(order.discount),
        total: Number(order.total),
        currency: order.currency,
      },
      payment: order.payments[0]
        ? {
            method: order.payments[0].method,
            transactionId: order.payments[0].transactionId,
            paidAt: order.payments[0].createdAt,
          }
        : null,
      gstDetails: {
        gstin: invoice.gstin,
        placeOfSupply: invoice.placeOfSupply,
        cgst: Number(order.tax) / 2, // Central GST (9%)
        sgst: Number(order.tax) / 2, // State GST (9%)
        igst: 0, // Integrated GST (for inter-state)
      },
      pdfUrl: invoice.pdfUrl,
    };

    return {
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      pdfUrl: invoice.pdfUrl,
      data: invoiceData,
    };
  }

  async getInvoice(invoiceId: string) {
    const invoice = await withDbErrorHandling(
      () =>
        prisma.invoice.findUnique({
          where: { id: invoiceId },
          include: {
            order: {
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
                      select: {
                        id: true,
                        name: true,
                        sku: true,
                      },
                    },
                    variant: {
                      select: {
                        id: true,
                        name: true,
                        sku: true,
                      },
                    },
                  },
                },
                shippingAddress: true,
                billingAddress: true,
                payments: {
                  where: { status: "PAID" },
                  take: 1,
                },
              },
            },
          },
        }),
      "Failed to load invoice"
    );

    if (!invoice) {
      throw new Error("Invoice not found");
    }

    const order = invoice.order;

    return {
      invoiceNumber: invoice.invoiceNumber,
      invoiceDate: invoice.createdAt,
      type: invoice.type,
      gstin: invoice.gstin,
      placeOfSupply: invoice.placeOfSupply,
      pdfUrl: invoice.pdfUrl,
      order: {
        orderNumber: order.orderNumber,
        orderDate: order.createdAt,
        customer: order.customer
          ? {
              name: order.customer.name,
              email: order.customer.email,
              phone: order.customer.phone,
            }
          : {
              email: order.guestEmail,
              phone: order.guestPhone,
            },
        items: order.items.map((item) => ({
          productName: item.product.name,
          variantName: item.variant?.name,
          sku: item.variant?.sku || item.product.sku,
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
      },
    };
  }

  private async generateInvoiceNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `INV-${year}-`;
    const sequence = Math.floor(Math.random() * 10000)
      .toString()
      .padStart(4, "0");
    const invoiceNumber = `${prefix}${sequence}`;

    // Check if exists
    const exists = await prisma.invoice.findUnique({
      where: { invoiceNumber },
    });

    if (exists) {
      return this.generateInvoiceNumber();
    }

    return invoiceNumber;
  }
}

