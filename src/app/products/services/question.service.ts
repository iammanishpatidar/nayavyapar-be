import { Role } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { RequestContext } from "./product.service";
import {
  CreateQuestionDto,
  AnswerQuestionDto,
} from "../dto/product.dto";

export class QuestionService {
  async getProductQuestions(productId: string, page = 1, pageSize = 20) {
    const [questions, total] = await withDbErrorHandling(
      () =>
        prisma.$transaction([
          prisma.productQuestion.findMany({
            where: {
              productId,
              isPublic: true,
            },
            include: {
              customer: {
                select: {
                  id: true,
                  name: true,
                  avatarUrl: true,
                },
              },
              answerer: {
                select: {
                  id: true,
                  name: true,
                  avatarUrl: true,
                },
              },
            },
            orderBy: [
              { answeredAt: "desc" },
              { createdAt: "desc" },
            ],
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          prisma.productQuestion.count({
            where: {
              productId,
              isPublic: true,
            },
          }),
        ]),
      "Failed to load questions"
    );

    return {
      items: questions,
      total,
      page,
      pageSize,
    };
  }

  async createQuestion(dto: CreateQuestionDto, context: RequestContext) {
    const question = await withDbErrorHandling(
      () =>
        prisma.productQuestion.create({
          data: {
            productId: dto.productId,
            customerId: context.userId,
            question: dto.question,
            isPublic: true,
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
      "Failed to create question"
    );

    return question;
  }

  async answerQuestion(
    questionId: string,
    dto: AnswerQuestionDto,
    context: RequestContext
  ) {
    const question = await withDbErrorHandling(
      () =>
        prisma.productQuestion.findUnique({
          where: { id: questionId },
          include: {
            product: {
              select: {
                sellerId: true,
              },
            },
          },
        }),
      "Failed to load question"
    );

    if (!question) {
      throw new Error("Question not found");
    }

    // Only seller, admin, or the question asker can answer
    const canAnswer =
      context.role === Role.ADMIN ||
      context.userId === question.product.sellerId ||
      context.userId === question.customerId;

    if (!canAnswer) {
      throw new Error("You do not have permission to answer this question");
    }

    const updated = await withDbErrorHandling(
      () =>
        prisma.productQuestion.update({
          where: { id: questionId },
          data: {
            answer: dto.answer,
            answeredBy: context.userId,
            answeredAt: new Date(),
          },
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
              },
            },
            answerer: {
              select: {
                id: true,
                name: true,
                avatarUrl: true,
              },
            },
          },
        }),
      "Failed to answer question"
    );

    return updated;
  }

  async deleteQuestion(questionId: string, context: RequestContext) {
    const question = await withDbErrorHandling(
      () =>
        prisma.productQuestion.findUnique({
          where: { id: questionId },
          include: {
            product: {
              select: {
                sellerId: true,
              },
            },
          },
        }),
      "Failed to load question"
    );

    if (!question) {
      throw new Error("Question not found");
    }

    const canDelete =
      context.role === Role.ADMIN ||
      context.userId === question.product.sellerId ||
      context.userId === question.customerId;

    if (!canDelete) {
      throw new Error("You do not have permission to delete this question");
    }

    await withDbErrorHandling(
      () => prisma.productQuestion.delete({ where: { id: questionId } }),
      "Failed to delete question"
    );
  }
}

