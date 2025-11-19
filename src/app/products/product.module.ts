import { Router } from "express";
import { ProductService } from "./services/product.service";
import { CategoryService } from "./services/category.service";
import { ReviewService } from "./services/review.service";
import { QuestionService } from "./services/question.service";
import { ProductController } from "./controllers/product.controller";
import { CategoryController } from "./controllers/category.controller";
import { ReviewController } from "./controllers/review.controller";
import { QuestionController } from "./controllers/question.controller";
import { ComparisonController } from "./controllers/comparison.controller";

export class ProductModule {
  private productService: ProductService;
  private categoryService: CategoryService;
  private reviewService: ReviewService;
  private questionService: QuestionService;
  private productController: ProductController;
  private categoryController: CategoryController;
  private reviewController: ReviewController;
  private questionController: QuestionController;
  private comparisonController: ComparisonController;

  constructor() {
    this.productService = new ProductService();
    this.categoryService = new CategoryService();
    this.reviewService = new ReviewService();
    this.questionService = new QuestionService();
    this.productController = new ProductController(this.productService);
    this.categoryController = new CategoryController(this.categoryService);
    this.reviewController = new ReviewController(this.reviewService);
    this.questionController = new QuestionController(this.questionService);
    this.comparisonController = new ComparisonController();
  }

  public getProductRouter(): Router {
    return this.productController.getRouter();
  }

  public getCategoryRouter(): Router {
    return this.categoryController.getRouter();
  }

  public getReviewRouter(): Router {
    return this.reviewController.getRouter();
  }

  public getQuestionRouter(): Router {
    return this.questionController.getRouter();
  }

  public getComparisonRouter(): Router {
    return this.comparisonController.getRouter();
  }
}

export const productModule = new ProductModule();



