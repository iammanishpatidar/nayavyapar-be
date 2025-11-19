import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { CreateCategoryDto, UpdateCategoryDto } from "../dto/product.dto";

export class CategoryService {
  async listCategories(includeChildren = true) {
    const categories = await withDbErrorHandling(
      () =>
        prisma.category.findMany({
          where: { parentId: null }, // Only root categories
          orderBy: { name: "asc" },
          include: includeChildren
            ? {
                children: {
                  orderBy: { name: "asc" },
                  include: {
                    children: {
                      orderBy: { name: "asc" },
                    },
                  },
                },
              }
            : undefined,
        }),
      "Failed to load categories"
    );
    return this.buildHierarchicalStructure(categories);
  }

  async getCategoryById(id: string) {
    const category = await withDbErrorHandling(
      () =>
        prisma.category.findUnique({
          where: { id },
          include: {
            parent: {
              include: {
                parent: true,
              },
            },
            children: {
              orderBy: { name: "asc" },
              include: {
                children: {
                  orderBy: { name: "asc" },
                },
              },
            },
          },
        }),
      "Failed to load category"
    );
    if (!category) {
      throw new Error("Category not found");
    }
    return category;
  }

  private buildHierarchicalStructure(categories: any[]): any[] {
    return categories.map((category) => ({
      id: category.id,
      name: category.name,
      slug: category.slug,
      description: category.description,
      parentId: category.parentId,
      children: category.children
        ? this.buildHierarchicalStructure(category.children)
        : [],
      path: this.buildCategoryPath(category),
    }));
  }

  private buildCategoryPath(category: any): string[] {
    const path: string[] = [category.name];
    let current = category;
    while (current.parent) {
      path.unshift(current.parent.name);
      current = current.parent;
    }
    return path;
  }

  async createCategory(dto: CreateCategoryDto) {
    const slug = await this.generateSlug(dto.name);
    const category = await withDbErrorHandling(
      () =>
        prisma.category.create({
          data: {
            name: dto.name,
            slug,
            description: dto.description,
            parentId: dto.parentId,
          },
        }),
      "Failed to create category"
    );
    return category;
  }

  async updateCategory(id: string, dto: UpdateCategoryDto) {
    const slug = dto.name ? await this.generateSlug(dto.name) : undefined;

    const category = await withDbErrorHandling(
      () =>
        prisma.category.update({
          where: { id },
          data: {
            name: dto.name ?? undefined,
            description: dto.description ?? undefined,
            parentId: dto.parentId ?? null,
            slug,
          },
        }),
      "Failed to update category"
    );

    return category;
  }

  async deleteCategory(id: string) {
    const linkedProducts = await prisma.product.count({
      where: {
        OR: [
          { categoryId: id },
          { categories: { some: { categoryId: id } } },
        ],
      },
    });

    if (linkedProducts > 0) {
      throw new Error(
        "Cannot delete category with associated products. Reassign products first."
      );
    }

    await withDbErrorHandling(
      () =>
        prisma.category.delete({
          where: { id },
        }),
      "Failed to delete category"
    );
  }

  private async generateSlug(name: string) {
    const base = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");
    const existing = await prisma.category.count({ where: { slug: base } });
    if (existing === 0) {
      return base;
    }
    return `${base}-${Date.now()}`;
  }
}

