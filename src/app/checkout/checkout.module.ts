import { Router } from "express";
import { CheckoutController } from "./controllers/checkout.controller";
import { PaymentController } from "./controllers/payment.controller";
import { ShippingController } from "./controllers/shipping.controller";
import { PromoCodeController } from "./controllers/promo.controller";

export class CheckoutModule {
  private checkoutController: CheckoutController;
  private paymentController: PaymentController;
  private shippingController: ShippingController;
  private promoCodeController: PromoCodeController;

  constructor() {
    this.checkoutController = new CheckoutController();
    this.paymentController = new PaymentController();
    this.shippingController = new ShippingController();
    this.promoCodeController = new PromoCodeController();
  }

  public getCheckoutRouter(): Router {
    return this.checkoutController.getRouter();
  }

  public getPaymentRouter(): Router {
    return this.paymentController.getRouter();
  }

  public getShippingRouter(): Router {
    return this.shippingController.getRouter();
  }

  public getPromoCodeRouter(): Router {
    return this.promoCodeController.getRouter();
  }
}

export const checkoutModule = new CheckoutModule();

