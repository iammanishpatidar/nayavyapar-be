import swaggerJsdoc from "swagger-jsdoc";
import { appConfig } from "./app.config";

const options: swaggerJsdoc.Options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "NaYaVyapar API",
      version: "1.0.0",
      description: "E-commerce API documentation for NaYaVyapar",
      contact: {
        name: "API Support",
        email: "support@nayavyapar.com",
      },
    },
    servers: [
      {
        url: `http://localhost:${appConfig.port}`,
        description: "Development server",
      },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
          description: "JWT token obtained from login endpoint",
        },
      },
      schemas: {
        User: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            name: { type: "string" },
            email: { type: "string", format: "email" },
            phone: { type: "string" },
            role: { type: "string", enum: ["ADMIN", "SELLER", "CUSTOMER"] },
            isActive: { type: "boolean" },
            createdAt: { type: "string", format: "date-time" },
            updatedAt: { type: "string", format: "date-time" },
          },
        },
        RegisterDto: {
          type: "object",
          required: ["name", "email", "password"],
          properties: {
            name: { type: "string", minLength: 2, maxLength: 50 },
            email: { type: "string", format: "email" },
            password: { type: "string", minLength: 8 },
            role: { type: "string", enum: ["ADMIN", "SELLER", "CUSTOMER"] },
          },
        },
        LoginDto: {
          type: "object",
          required: ["email", "password"],
          properties: {
            email: { type: "string", format: "email" },
            password: { type: "string" },
          },
        },
        ChangePasswordDto: {
          type: "object",
          required: ["currentPassword", "newPassword"],
          properties: {
            currentPassword: { type: "string" },
            newPassword: { type: "string", minLength: 8 },
          },
        },
        AuthResponse: {
          type: "object",
          properties: {
            user: { $ref: "#/components/schemas/User" },
            accessToken: { type: "string" },
            refreshToken: { type: "string" },
          },
        },
        Product: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            name: { type: "string" },
            description: { type: "string" },
            sku: { type: "string" },
            price: { type: "number", format: "decimal" },
            status: { type: "string", enum: ["DRAFT", "PUBLISHED", "ARCHIVED"] },
            categoryId: { type: "string", format: "uuid" },
            sellerId: { type: "string", format: "uuid" },
            mainImageUrl: { type: "string" },
            videoUrl: { type: "string" },
            view360Url: { type: "string" },
            avgRating: { type: "number" },
            reviewCount: { type: "integer" },
          },
        },
        Cart: {
          type: "object",
          properties: {
            id: { type: "string", format: "uuid" },
            userId: { type: "string", format: "uuid" },
            items: { type: "array", items: { type: "object" } },
            total: { type: "number" },
          },
        },
        Error: {
          type: "object",
          properties: {
            success: { type: "boolean", example: false },
            message: { type: "string" },
            errors: { type: "object" },
          },
        },
        SuccessResponse: {
          type: "object",
          properties: {
            success: { type: "boolean", example: true },
            message: { type: "string" },
            data: { type: "object" },
          },
        },
      },
    },
    tags: [
      { name: "Auth", description: "Authentication and authorization endpoints" },
      { name: "Products", description: "Product catalog and management" },
      { name: "Cart", description: "Shopping cart operations" },
    ],
  },
  apis: ["./src/app/**/*.ts", "./src/server.ts"],
};

export const swaggerSpec = swaggerJsdoc(options);
