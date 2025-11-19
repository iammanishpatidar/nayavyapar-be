# Complete Swagger API Documentation

This file lists all API endpoints that should be documented in Swagger. The Swagger UI is available at `/api/docs`.

## Authentication Endpoints (`/api/auth`)
- ✅ POST `/register` - Register new user
- ✅ POST `/login` - Login user
- ✅ POST `/logout` - Logout user
- ✅ POST `/refresh` - Refresh access token
- ✅ POST `/change-password` - Change password (authenticated)
- ✅ POST `/send-otp` - Send OTP for phone login
- ✅ POST `/verify-otp` - Verify OTP and login
- ✅ POST `/social-login` - Social media login
- ✅ POST `/forgot-password` - Request password reset
- ✅ POST `/reset-password` - Reset password with token

## User Endpoints (`/api/users`)
- GET `/profile` - Get user profile (authenticated)
- PUT `/profile` - Update user profile (authenticated)
- GET `/addresses` - List user addresses
- POST `/addresses` - Add new address
- PUT `/addresses/:id` - Update address
- DELETE `/addresses/:id` - Delete address

## Product Endpoints (`/api/products`)
- ✅ GET `/` - List products with filters
- ✅ GET `/:id` - Get product details
- ✅ POST `/` - Create product (Admin/Seller)
- ✅ PUT `/:id` - Update product (Admin/Seller)
- ✅ DELETE `/:id` - Delete product (Admin/Seller)
- PATCH `/:id/status` - Update product status

## Category Endpoints (`/api/categories`)
- GET `/` - List categories
- GET `/:id` - Get category details
- POST `/` - Create category (Admin)
- PUT `/:id` - Update category (Admin)
- DELETE `/:id` - Delete category (Admin)

## Review Endpoints (`/api/products/reviews`)
- GET `/` - List product reviews
- GET `/:id` - Get review details
- POST `/` - Create review (authenticated)
- PUT `/:id` - Update review (authenticated)
- DELETE `/:id` - Delete review (authenticated)

## Question Endpoints (`/api/products/questions`)
- GET `/` - List product questions
- POST `/` - Ask question (authenticated)
- POST `/:id/answer` - Answer question (Admin/Seller)
- DELETE `/:id` - Delete question

## Comparison Endpoints (`/api/products/compare`)
- GET `/` - Compare products

## Cart Endpoints (`/api/cart`)
- ✅ GET `/` - Get cart
- ✅ POST `/items` - Add to cart
- PATCH `/items/:id` - Update cart item
- DELETE `/items/:id` - Remove from cart
- POST `/items/:id/save-for-later` - Save for later
- POST `/items/:id/move-to-wishlist` - Move to wishlist
- DELETE `/` - Clear cart

## Wishlist Endpoints (`/api/wishlists`)
- GET `/` - List wishlists
- GET `/:id` - Get wishlist
- POST `/` - Create wishlist
- PUT `/:id` - Update wishlist
- DELETE `/:id` - Delete wishlist
- POST `/:id/items` - Add item to wishlist
- DELETE `/:id/items/:itemId` - Remove item
- POST `/:id/items/:itemId/move-to-cart` - Move to cart

## Reminder Endpoints (`/api/reminders`)
- GET `/cart` - List cart reminders
- POST `/cart` - Create cart reminder
- DELETE `/cart/:id` - Cancel reminder
- GET `/stock` - List stock alerts
- POST `/stock` - Create stock alert
- DELETE `/stock/:id` - Cancel alert

## Checkout Endpoints (`/api/checkout`)
- GET `/summary` - Get checkout summary
- POST `/orders` - Create order (authenticated)
- POST `/orders/guest` - Create guest order

## Payment Endpoints (`/api/payments`)
- POST `/initiate` - Initiate payment
- POST `/verify` - Verify payment

## Shipping Endpoints (`/api/shipping`)
- GET `/methods` - List shipping methods
- GET `/methods/:id` - Get shipping method
- POST `/calculate` - Calculate shipping cost
- POST `/methods` - Create method (Admin)
- PUT `/methods/:id` - Update method (Admin)
- DELETE `/methods/:id` - Delete method (Admin)

## Promo Code Endpoints (`/api/promo-codes`)
- GET `/` - List promo codes
- GET `/:code` - Get promo code
- POST `/validate` - Validate promo code
- POST `/` - Create promo code (Admin)
- PUT `/:id` - Update promo code (Admin)
- DELETE `/:id` - Delete promo code (Admin)

## Order Endpoints (`/api/orders`)
- GET `/` - List orders (authenticated)
- GET `/:id` - Get order details
- GET `/:id/tracking` - Get order tracking
- GET `/guest/:orderNumber` - Get guest order
- POST `/:id/cancel` - Cancel order
- PATCH `/:id/address` - Update order address
- PATCH `/:id/items` - Update order item quantity
- POST `/:id/invoice` - Generate invoice
- GET `/invoices/:invoiceId` - Get invoice

## Admin Endpoints (`/api/admin`)
- GET `/dashboard` - Dashboard data
- GET `/analytics/sales` - Sales report
- GET `/users` - List users
- GET `/users/stats` - User statistics
- GET `/users/:id` - Get user
- PATCH `/users/:id` - Update user
- DELETE `/users/:id` - Delete user
- GET `/products` - List all products
- GET `/products/stats` - Product statistics
- POST `/products/bulk` - Bulk product operations
- POST `/inventory` - Update inventory
- GET `/inventory/report` - Inventory report
- GET `/attributes` - List attributes
- POST `/attributes` - Create attribute
- GET `/orders` - List all orders
- GET `/banners` - List banners
- POST `/banners` - Create banner
- GET `/homepage` - Get homepage content
- PUT `/homepage/:section` - Update homepage
- GET `/reviews/pending` - Pending reviews
- PATCH `/reviews/:id/moderate` - Moderate review
- GET `/support/tickets` - List tickets
- POST `/support/tickets` - Create ticket
- GET `/support/stats` - Support statistics

