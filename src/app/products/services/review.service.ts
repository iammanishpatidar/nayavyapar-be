import { ReviewStatus, Role } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { RequestContext } from "./product.service";
import {
  CreateReviewDto,
  UpdateReviewDto,
} from "../dto/product.dto";

export class ReviewService {
  async getProductReviews(productId: string, page = 1, pageSize = 20) {
    const [reviews, total] = await withDbErrorHandling(
      () =>
        prisma.$transaction([
          prisma.review.findMany({
            where: {
              productId,
              status: ReviewStatus.APPROVED,
            },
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
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          prisma.review.count({
            where: {
              productId,
              status: ReviewStatus.APPROVED,
            },
          }),
        ]),
      "Failed to load reviews"
    );

    return {
      items: reviews,
      total,
      page,
      pageSize,
    };
  }

  async createReview(dto: CreateReviewDto, context: RequestContext) {
    // Check if user already reviewed this product
    const existingReview = await prisma.review.findUnique({
      where: {
        productId_customerId: {
          productId: dto.productId,
          customerId: context.userId,
        },
      },
    });

    if (existingReview) {
      throw new Error("You have already reviewed this product");
    }

    // Validate rating
    if (dto.rating < 1 || dto.rating > 5) {
      throw new Error("Rating must be between 1 and 5");
    }

    const review = await withDbErrorHandling(
      () =>
        prisma.review.create({
          data: {
            productId: dto.productId,
            customerId: context.userId,
            rating: dto.rating,
            title: dto.title,
            comment: dto.comment,
            orderItemId: dto.orderItemId,
            status: ReviewStatus.PENDING,
          },
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
              },
            },
          },
        }),
      "Failed to create review"
    );

    return review;
  }

  async updateReview(
    reviewId: string,
    dto: UpdateReviewDto,
    context: RequestContext
  ) {
    const existing = await withDbErrorHandling(
      () => prisma.review.findUnique({ where: { id: reviewId } }),
      "Failed to load review"
    );

    if (!existing) {
      throw new Error("Review not found");
    }

    if (existing.customerId !== context.userId) {
      throw new Error("You can only update your own reviews");
    }

    if (dto.rating !== undefined && (dto.rating < 1 || dto.rating > 5)) {
      throw new Error("Rating must be between 1 and 5");
    }

    const review = await withDbErrorHandling(
      () =>
        prisma.review.update({
          where: { id: reviewId },
          data: {
            rating: dto.rating,
            title: dto.title,
            comment: dto.comment,
            status: ReviewStatus.PENDING, // Reset to pending for moderation
          },
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
              },
            },
          },
        }),
      "Failed to update review"
    );

    return review;
  }

  async deleteReview(reviewId: string, context: RequestContext) {
    const existing = await withDbErrorHandling(
      () => prisma.review.findUnique({ where: { id: reviewId } }),
      "Failed to load review"
    );

    if (!existing) {
      throw new Error("Review not found");
    }

    if (
      existing.customerId !== context.userId &&
      context.role !== Role.ADMIN
    ) {
      throw new Error("You do not have permission to delete this review");
    }

    await withDbErrorHandling(
      () => prisma.review.delete({ where: { id: reviewId } }),
      "Failed to delete review"
    );
  }

  async getProductRatingStats(productId: string) {
    const reviews = await withDbErrorHandling(
      () =>
        prisma.review.findMany({
          where: {
            productId,
            status: ReviewStatus.APPROVED,
          },
          select: { rating: true },
        }),
      "Failed to load reviews"
    );

    if (reviews.length === 0) {
      return {
        average: 0,
        count: 0,
        distribution: [1, 2, 3, 4, 5].map((star) => ({ star, count: 0 })),
      };
    }

    const totalRating = reviews.reduce((sum, r) => sum + r.rating, 0);
    const average = totalRating / reviews.length;
    const distribution = [1, 2, 3, 4, 5].map((star) => ({
      star,
      count: reviews.filter((r) => r.rating === star).length,
    }));

    return {
      average: Math.round(average * 10) / 10,
      count: reviews.length,
      distribution,
    };
  }
}

