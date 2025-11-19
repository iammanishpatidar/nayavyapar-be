import { ReviewStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { ModerateReviewDto } from "../dto/admin.dto";

export class ReviewModerationService {
  async getPendingReviews(page = 1, pageSize = 20) {
    const [reviews, total] = await withDbErrorHandling(
      () =>
        prisma.$transaction([
          prisma.review.findMany({
            where: { status: ReviewStatus.PENDING },
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  mainImageUrl: true,
                },
              },
              customer: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                  avatarUrl: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          prisma.review.count({
            where: { status: ReviewStatus.PENDING },
          }),
        ]),
      "Failed to load pending reviews"
    );

    return {
      items: reviews.map((review) => ({
        id: review.id,
        product: review.product,
        customer: review.customer,
        rating: review.rating,
        title: review.title,
        comment: review.comment,
        createdAt: review.createdAt,
      })),
      total,
      page,
      pageSize,
    };
  }

  async moderateReview(reviewId: string, dto: ModerateReviewDto) {
    const review = await withDbErrorHandling(
      () =>
        prisma.review.update({
          where: { id: reviewId },
          data: {
            status: dto.status,
          },
          include: {
            product: {
              select: {
                id: true,
                name: true,
              },
            },
            customer: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        }),
      "Failed to moderate review"
    );

    return {
      id: review.id,
      status: review.status,
      product: review.product,
      customer: review.customer,
    };
  }

  async getReviewStats() {
    const [byStatus, recentReviews, averageRating] = await withDbErrorHandling(
      () =>
        prisma.$transaction([
          prisma.review.groupBy({
            by: ["status"],
            _count: true,
          }),
          prisma.review.findMany({
            orderBy: { createdAt: "desc" },
            take: 10,
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                },
              },
              customer: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          }),
          prisma.review.aggregate({
            where: { status: ReviewStatus.APPROVED },
            _avg: {
              rating: true,
            },
            _count: true,
          }),
        ]),
      "Failed to load review statistics"
    );

    return {
      byStatus: byStatus.reduce(
        (acc, item) => {
          acc[item.status] = item._count;
          return acc;
        },
        {} as Record<ReviewStatus, number>
      ),
      pendingCount: byStatus.find((s) => s.status === ReviewStatus.PENDING)
        ?._count || 0,
      averageRating: averageRating._avg.rating
        ? Math.round((averageRating._avg.rating || 0) * 10) / 10
        : 0,
      totalApproved: averageRating._count,
      recent: recentReviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        status: r.status,
        product: r.product,
        customer: r.customer,
        createdAt: r.createdAt,
      })),
    };
  }
}

