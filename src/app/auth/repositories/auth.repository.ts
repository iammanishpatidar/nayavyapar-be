import { User, Role, Prisma, OAuthProvider } from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { UserEntity } from "../entities/user.entity";

// Helper to handle connection errors gracefully
async function withConnectionRetry<T>(
  operation: () => Promise<T>,
  operationName: string
): Promise<T> {
  try {
    return await operation();
  } catch (error: unknown) {
    const errorMessage = error instanceof Error ? error.message : String(error);
    
    // Check if it's a connection error
    if (
      errorMessage.includes("Can't reach database server") ||
      errorMessage.includes("P1001") ||
      errorMessage.includes("connection")
    ) {
      // eslint-disable-next-line no-console
      console.error(`❌ Database connection error in ${operationName}:`, errorMessage);
      throw new Error(
        "Database connection failed. Please check:\n" +
          "1. Supabase dashboard - Is database paused? Resume it.\n" +
          "2. DATABASE_URL in .env file is correct\n" +
          "3. Network connectivity to database server\n" +
          "4. Try using connection pooling (port 6543) instead of direct (5432)"
      );
    }
    
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2021") {
        throw new Error(
          "Required database tables are missing. Please run:\n" +
            "  npm run prisma:migrate\nor\n" +
            "  npx prisma db push\n\nThis will create the 'users' table in the database."
        );
      }
    }

    throw new Error(errorMessage);
  }
}

export class AuthRepository {
  async findByEmail(email: string): Promise<User | null> {
    return withConnectionRetry(
      () =>
        prisma.user.findUnique({
          where: { email: email.toLowerCase() },
        }),
      "findByEmail"
    );
  }

  async findById(id: string): Promise<User | null> {
    return withConnectionRetry(
      () =>
        prisma.user.findUnique({
          where: { id },
        }),
      "findById"
    );
  }

  async create(data: {
    name: string;
    email: string;
    password: string;
    role: Role;
    phone?: string;
    isEmailVerified?: boolean;
    isPhoneVerified?: boolean;
  }): Promise<User> {
    return withConnectionRetry(
      () =>
        prisma.user.create({
          data: {
            name: data.name,
            email: data.email.toLowerCase(),
            password: data.password,
            role: data.role,
            phone: data.phone,
            isEmailVerified: data.isEmailVerified ?? false,
            isPhoneVerified: data.isPhoneVerified ?? false,
          },
        }),
      "create"
    );
  }

  async findByPhone(phone: string): Promise<User | null> {
    return withConnectionRetry(
      () =>
        prisma.user.findFirst({
          where: { phone },
        }),
      "findByPhone"
    );
  }

  async upsertOAuthAccount(data: {
    provider: OAuthProvider;
    providerUserId: string;
    accessToken?: string;
    refreshToken?: string;
    expiresAt?: Date;
    profile: {
      name: string;
      email: string;
      avatarUrl?: string;
    };
  }): Promise<User> {
    return withConnectionRetry(
      async () => {
        const existingAccount = await prisma.oAuthAccount.findUnique({
          where: {
            provider_providerUserId: {
              provider: data.provider,
              providerUserId: data.providerUserId,
            },
          },
          include: { user: true },
        });

        if (existingAccount?.user) {
          await prisma.oAuthAccount.update({
            where: { id: existingAccount.id },
            data: {
              accessToken: data.accessToken,
              refreshToken: data.refreshToken,
              expiresAt: data.expiresAt,
            },
          });
          return existingAccount.user;
        }

        const user =
          (await prisma.user.findUnique({
            where: { email: data.profile.email.toLowerCase() },
          })) ??
          (await prisma.user.create({
            data: {
              name: data.profile.name,
              email: data.profile.email.toLowerCase(),
              password: "",
              avatarUrl: data.profile.avatarUrl,
              isEmailVerified: true,
            },
          }));

        await prisma.oAuthAccount.create({
          data: {
            provider: data.provider,
            providerUserId: data.providerUserId,
            accessToken: data.accessToken,
            refreshToken: data.refreshToken,
            expiresAt: data.expiresAt,
            userId: user.id,
          },
        });

        return user;
      },
      "upsertOAuthAccount"
    );
  }

  async updateProfile(
    userId: string,
    data: Partial<User>
  ): Promise<User> {
    return withConnectionRetry(
      () =>
        prisma.user.update({
          where: { id: userId },
          data,
        }),
      "updateProfile"
    );
  }

  async createUserPreferences(userId: string) {
    await withConnectionRetry(
      () =>
        prisma.userPreference.upsert({
          where: { userId },
          update: {},
          create: {
            userId,
          },
        }),
      "createUserPreferences"
    );
  }

  async updatePassword(id: string, hashedPassword: string): Promise<User> {
    return withConnectionRetry(
      () =>
        prisma.user.update({
          where: { id },
          data: { password: hashedPassword },
        }),
      "updatePassword"
    );
  }

  async update(id: string, data: Partial<User>): Promise<User> {
    return withConnectionRetry(
      () =>
        prisma.user.update({
          where: { id },
          data,
        }),
      "update"
    );
  }

  async delete(id: string): Promise<void> {
    return withConnectionRetry(
      async () => {
        await prisma.user.delete({
          where: { id },
        });
      },
      "delete"
    );
  }

  mapToEntity(user: User): UserEntity {
    return new UserEntity({
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    });
  }
}

