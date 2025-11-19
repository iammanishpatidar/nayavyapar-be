import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import morgan from "morgan";
import swaggerUi from "swagger-ui-express";
import { swaggerSpec } from "./config/swagger.config";
import { authModule } from "./app/auth/auth.module";
import { userModule } from "./app/user/user.module";
import { productModule } from "./app/products/product.module";
import { cartModule } from "./app/cart/cart.module";
import { checkoutModule } from "./app/checkout/checkout.module";
import { orderModule } from "./app/order/order.module";
import { adminModule } from "./app/admin/admin.module";
import { authRateLimiter } from "./middleware/rate-limit";

function getAllowedOrigins() {
  const value = process.env.FRONTEND_ORIGIN ?? "http://localhost:3000";
  return value
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

export function createApp() {
  const app = express();
  const allowedOrigins = getAllowedOrigins();

  // Add request logging
  app.use((req, res, next) => {
    // eslint-disable-next-line no-console
    console.log(`${req.method} ${req.path}`);
    next();
  });

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }
        if (allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(null, true); // Allow all origins for now
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: "1mb" }));
  app.use(cookieParser());

  app.use(morgan("dev"));

  // Swagger JSON endpoint
  app.get("/api/docs.json", (_request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.send(swaggerSpec);
  });

  // Swagger UI
  const swaggerUiOptions: swaggerUi.SwaggerUiOptions = {
    customCss: ".swagger-ui .topbar { display: none }",
    customSiteTitle: "NaYaVyapar API Documentation",
    swaggerOptions: {
      persistAuthorization: true,
      displayRequestDuration: true,
      filter: true,
      docExpansion: "list",
      defaultModelsExpandDepth: 2,
      defaultModelExpandDepth: 2,
      supportedSubmitMethods: ["get", "post", "put", "patch", "delete"],
      tryItOutEnabled: true,
    },
  };

  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec, swaggerUiOptions));

  // Auth routes
  app.use("/api/auth", authRateLimiter, authModule.getRouter());
  app.use("/api/users", userModule.getRouter());

  // Product routes
  app.use("/api/products", productModule.getProductRouter());
  app.use("/api/categories", productModule.getCategoryRouter());
  app.use("/api/products/reviews", productModule.getReviewRouter());
  app.use("/api/products/questions", productModule.getQuestionRouter());
  app.use("/api/products/compare", productModule.getComparisonRouter());

  // Cart & Wishlist routes
  app.use("/api/cart", cartModule.getCartRouter());
  app.use("/api/wishlists", cartModule.getWishlistRouter());
  app.use("/api/reminders", cartModule.getReminderRouter());

  // Checkout & Payment routes
  app.use("/api/checkout", checkoutModule.getCheckoutRouter());
  app.use("/api/payments", checkoutModule.getPaymentRouter());
  app.use("/api/shipping", checkoutModule.getShippingRouter());
  app.use("/api/promo-codes", checkoutModule.getPromoCodeRouter());

  // Order Management routes
  app.use("/api/orders", orderModule.getOrderRouter());

  // Admin Panel routes
  app.use("/api/admin", adminModule.getAdminRouter());

  app.use(
    (
      error: Error & { status?: number },
      _request: express.Request,
      response: express.Response
    ) => {
      // eslint-disable-next-line no-console
      console.error(error);
      response
        .status(error.status || 500)
        .json({ message: error.message || "Internal server error" });
    }
  );

  return app;
}

