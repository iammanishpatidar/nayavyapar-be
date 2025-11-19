import {
  Router,
  type Request as ExpressRequest,
  type Response as ExpressResponse,
} from "express";
import { validateDto } from "../../../utils/validation";
import {
  QuestionService,
} from "../services/question.service";
import {
  CreateQuestionDto,
  AnswerQuestionDto,
} from "../dto/product.dto";
import {
  jwtAuthMiddleware,
  AuthenticatedRequest,
} from "../../auth/guards/jwt-auth.guard";

export class QuestionController {
  private router: Router;

  constructor(private questionService: QuestionService) {
    this.router = Router();
    this.setupRoutes();
  }

  public getRouter() {
    return this.router;
  }

  private setupRoutes() {
    this.router.get("/product/:productId", this.getProductQuestions);

    this.router.post(
      "/",
      jwtAuthMiddleware(),
      validateDto(CreateQuestionDto),
      this.createQuestion
    );

    this.router.post(
      "/:id/answer",
      jwtAuthMiddleware(),
      validateDto(AnswerQuestionDto),
      this.answerQuestion
    );

    this.router.delete("/:id", jwtAuthMiddleware(), this.deleteQuestion);
  }

  private getProductQuestions = async (
    req: ExpressRequest,
    res: ExpressResponse
  ) => {
    try {
      const page = req.query.page ? Number(req.query.page) : 1;
      const pageSize = req.query.pageSize ? Number(req.query.pageSize) : 20;
      const result = await this.questionService.getProductQuestions(
        req.params.productId,
        page,
        pageSize
      );
      res.json({ success: true, data: result });
    } catch (error) {
      res.status(500).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to load questions",
      });
    }
  };

  private createQuestion = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as CreateQuestionDto;
      const question = await this.questionService.createQuestion(dto, context);
      res.status(201).json({ success: true, data: question });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error
            ? error.message
            : "Failed to create question",
      });
    }
  };

  private answerQuestion = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      const dto = req.body as AnswerQuestionDto;
      const question = await this.questionService.answerQuestion(
        req.params.id,
        dto,
        context
      );
      res.json({ success: true, data: question });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to answer question",
      });
    }
  };

  private deleteQuestion = async (
    req: AuthenticatedRequest,
    res: ExpressResponse
  ) => {
    try {
      const context = this.getContext(req);
      await this.questionService.deleteQuestion(req.params.id, context);
      res.json({ success: true, message: "Question deleted" });
    } catch (error) {
      res.status(400).json({
        success: false,
        message:
          error instanceof Error ? error.message : "Failed to delete question",
      });
    }
  };

  private getContext(req: AuthenticatedRequest) {
    if (!req.user) {
      throw new Error("User context missing");
    }
    return {
      userId: req.user.userId,
      role: req.user.role as import("@prisma/client").Role,
    };
  }
}

