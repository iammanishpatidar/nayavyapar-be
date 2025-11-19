import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { CreateProductAttributeDto } from "../dto/admin.dto";

export class AttributeManagementService {
  async listAttributes() {
    const attributes = await withDbErrorHandling(
      () =>
        prisma.productAttribute.findMany({
          orderBy: { name: "asc" },
        }),
      "Failed to load attributes"
    );

    return attributes.map((attr) => ({
      id: attr.id,
      name: attr.name,
      slug: attr.slug,
      type: attr.type,
      options: attr.options,
      isRequired: attr.isRequired,
      isFilterable: attr.isFilterable,
      createdAt: attr.createdAt,
    }));
  }

  async getAttributeById(id: string) {
    const attribute = await withDbErrorHandling(
      () =>
        prisma.productAttribute.findUnique({
          where: { id },
        }),
      "Failed to load attribute"
    );

    if (!attribute) {
      throw new Error("Attribute not found");
    }

    return attribute;
  }

  async createAttribute(dto: CreateProductAttributeDto) {
    const slug = this.generateSlug(dto.name);

    const attribute = await withDbErrorHandling(
      () =>
        prisma.productAttribute.create({
          data: {
            name: dto.name,
            slug,
            type: dto.type || "TEXT",
            options: dto.options ? (dto.options as any) : null,
            isRequired: dto.isRequired || false,
            isFilterable: dto.isFilterable ?? true,
          },
        }),
      "Failed to create attribute"
    );

    return attribute;
  }

  async updateAttribute(
    id: string,
    dto: Partial<CreateProductAttributeDto>
  ) {
    const attribute = await withDbErrorHandling(
      () =>
        prisma.productAttribute.update({
          where: { id },
          data: {
            name: dto.name,
            type: dto.type,
            options: dto.options,
            isRequired: dto.isRequired,
            isFilterable: dto.isFilterable,
          },
        }),
      "Failed to update attribute"
    );

    return attribute;
  }

  async deleteAttribute(id: string) {
    await withDbErrorHandling(
      () => prisma.productAttribute.delete({ where: { id } }),
      "Failed to delete attribute"
    );
  }

  private generateSlug(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "");
  }
}

