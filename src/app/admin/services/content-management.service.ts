import { Prisma, BannerStatus } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import {
  CreateBannerDto,
  UpdateBannerDto,
  UpdateHomepageContentDto,
} from "../dto/admin.dto";

export class ContentManagementService {
  async listBanners(filters?: { type?: string; status?: BannerStatus }) {
    const where: any = {};

    if (filters?.type) {
      where.type = filters.type;
    }

    if (filters?.status) {
      where.status = filters.status;
    }

    const banners = await withDbErrorHandling(
      () =>
        prisma.banner.findMany({
          where,
          orderBy: [{ position: "asc" }, { createdAt: "desc" }],
        }),
      "Failed to load banners"
    );

    return banners.map((banner) => ({
      id: banner.id,
      title: banner.title,
      description: banner.description,
      imageUrl: banner.imageUrl,
      linkUrl: banner.linkUrl,
      type: banner.type,
      status: banner.status,
      position: banner.position,
      startDate: banner.startDate,
      endDate: banner.endDate,
      clicks: banner.clicks,
      views: banner.views,
      createdAt: banner.createdAt,
    }));
  }

  async createBanner(dto: CreateBannerDto) {
    const banner = await withDbErrorHandling(
      () =>
        prisma.banner.create({
          data: {
            title: dto.title,
            description: dto.description,
            imageUrl: dto.imageUrl,
            linkUrl: dto.linkUrl,
            type: dto.type,
            position: dto.position || 0,
            startDate: dto.startDate ? new Date(dto.startDate) : null,
            endDate: dto.endDate ? new Date(dto.endDate) : null,
            status: BannerStatus.ACTIVE,
          },
        }),
      "Failed to create banner"
    );

    return banner;
  }

  async updateBanner(id: string, dto: UpdateBannerDto) {
    const banner = await withDbErrorHandling(
      () =>
        prisma.banner.update({
          where: { id },
          data: {
            title: dto.title,
            description: dto.description,
            imageUrl: dto.imageUrl,
            linkUrl: dto.linkUrl,
            status: dto.status,
            position: dto.position,
          },
        }),
      "Failed to update banner"
    );

    return banner;
  }

  async deleteBanner(id: string) {
    await withDbErrorHandling(
      () => prisma.banner.delete({ where: { id } }),
      "Failed to delete banner"
    );
  }

  async getHomepageContent() {
    const content = await withDbErrorHandling(
      () =>
        prisma.homepageContent.findMany({
          where: { isActive: true },
          orderBy: { section: "asc" },
        }),
      "Failed to load homepage content"
    );

    return content.reduce(
      (acc, item) => {
        acc[item.section] = {
          id: item.id,
          title: item.title,
          content: item.content,
          data: item.data,
          isActive: item.isActive,
        };
        return acc;
      },
      {} as Record<string, any>
    );
  }

  async updateHomepageContent(
    section: string,
    dto: UpdateHomepageContentDto
  ) {
    const content = await withDbErrorHandling(
      () =>
        prisma.homepageContent.upsert({
          where: { section },
          update: {
            title: dto.title,
            content: dto.content,
            data: dto.data as Prisma.InputJsonValue,
            isActive: dto.isActive,
          },
          create: {
            section,
            title: dto.title,
            content: dto.content,
            data: dto.data as Prisma.InputJsonValue,
            isActive: dto.isActive ?? true,
          },
        }),
      "Failed to update homepage content"
    );

    return content;
  }
}

