import { Role } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import { UpdateUserDto, UserFiltersDto } from "../dto/admin.dto";

export class UserManagementService {
  async listUsers(filters: UserFiltersDto) {
    const page = filters.page && filters.page > 0 ? filters.page : 1;
    const pageSize =
      filters.pageSize && filters.pageSize > 0 ? filters.pageSize : 20;

    const where: any = {};

    if (filters.role) {
      where.role = filters.role;
    }

    if (filters.isActive !== undefined) {
      where.isActive = filters.isActive;
    }

    if (filters.search) {
      where.OR = [
        { name: { contains: filters.search, mode: "insensitive" } },
        { email: { contains: filters.search, mode: "insensitive" } },
        { phone: { contains: filters.search, mode: "insensitive" } },
      ];
    }

    const [users, total] = await withDbErrorHandling(
      () =>
        prisma.$transaction([
          prisma.user.findMany({
            where,
            select: {
              id: true,
              name: true,
              email: true,
              phone: true,
              role: true,
              isActive: true,
              isEmailVerified: true,
              isPhoneVerified: true,
              avatarUrl: true,
              createdAt: true,
              _count: {
                select: {
                  sellerProducts: true,
                  customerOrders: true,
                  reviews: true,
                },
              },
            },
            orderBy: { createdAt: "desc" },
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          prisma.user.count({ where }),
        ]),
      "Failed to load users"
    );

    return {
      items: users.map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone,
        role: user.role,
        isActive: user.isActive,
        isEmailVerified: user.isEmailVerified,
        isPhoneVerified: user.isPhoneVerified,
        avatarUrl: user.avatarUrl,
        stats: {
          products: user._count.sellerProducts,
          orders: user._count.customerOrders,
          reviews: user._count.reviews,
        },
        createdAt: user.createdAt,
      })),
      total,
      page,
      pageSize,
    };
  }

  async getUserById(userId: string) {
    const user = await withDbErrorHandling(
      () =>
        prisma.user.findUnique({
          where: { id: userId },
          select: {
            id: true,
            name: true,
            email: true,
            phone: true,
            role: true,
            isActive: true,
            isEmailVerified: true,
            isPhoneVerified: true,
            avatarUrl: true,
            createdAt: true,
            updatedAt: true,
            _count: {
              select: {
                sellerProducts: true,
                customerOrders: true,
                reviews: true,
                carts: true,
                wishlists: true,
              },
            },
          },
        }),
      "Failed to load user"
    );

    if (!user) {
      throw new Error("User not found");
    }

    return {
      ...user,
      stats: user._count,
    };
  }

  async updateUser(userId: string, dto: UpdateUserDto) {
    const user = await withDbErrorHandling(
      () =>
        prisma.user.update({
          where: { id: userId },
          data: {
            name: dto.name,
            email: dto.email,
            role: dto.role,
            isActive: dto.isActive,
          },
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
            isActive: true,
            updatedAt: true,
          },
        }),
      "Failed to update user"
    );

    return user;
  }

  async deleteUser(userId: string) {
    // Check if user has orders or products
    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        _count: {
          select: {
            sellerProducts: true,
            customerOrders: true,
          },
        },
      },
    });

    if (!user) {
      throw new Error("User not found");
    }

    if (user._count.sellerProducts > 0 || user._count.customerOrders > 0) {
      throw new Error(
        "Cannot delete user with associated products or orders. Deactivate instead."
      );
    }

    await withDbErrorHandling(
      () => prisma.user.delete({ where: { id: userId } }),
      "Failed to delete user"
    );
  }

  async getUserStats() {
    const [totalUsers, activeUsers, byRole, recentUsers] =
      await withDbErrorHandling(
        () =>
          prisma.$transaction([
            prisma.user.count(),
            prisma.user.count({ where: { isActive: true } }),
            prisma.user.groupBy({
              by: ["role"],
              _count: true,
            }),
            prisma.user.findMany({
              orderBy: { createdAt: "desc" },
              take: 10,
              select: {
                id: true,
                name: true,
                email: true,
                role: true,
                createdAt: true,
              },
            }),
          ]),
        "Failed to load user statistics"
      );

    return {
      total: totalUsers,
      active: activeUsers,
      inactive: totalUsers - activeUsers,
      byRole: byRole.reduce(
        (acc, item) => {
          acc[item.role] = item._count;
          return acc;
        },
        {} as Record<Role, number>
      ),
      recentUsers,
    };
  }
}

