import {
  SupportTicketStatus,
  SupportTicketPriority,
} from "@prisma/client";
import { prisma } from "../../../lib/prisma";
import { withDbErrorHandling } from "../../../utils/db-connection";
import {
  CreateSupportTicketDto,
  UpdateSupportTicketDto,
  AddSupportMessageDto,
} from "../dto/admin.dto";

export class SupportService {
  async listTickets(filters?: {
    status?: SupportTicketStatus;
    priority?: SupportTicketPriority;
    assignedTo?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = filters?.page && filters.page > 0 ? filters.page : 1;
    const pageSize =
      filters?.pageSize && filters.pageSize > 0 ? filters.pageSize : 20;

    const where: any = {};

    if (filters?.status) {
      where.status = filters.status;
    }

    if (filters?.priority) {
      where.priority = filters.priority;
    }

    if (filters?.assignedTo) {
      where.assignedTo = filters.assignedTo;
    }

    const [tickets, total] = await withDbErrorHandling(
      () =>
        prisma.$transaction([
          prisma.supportTicket.findMany({
            where,
            include: {
              customer: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
              order: {
                select: {
                  id: true,
                  orderNumber: true,
                },
              },
              assignee: {
                select: {
                  id: true,
                  name: true,
                  email: true,
                },
              },
              messages: {
                orderBy: { createdAt: "desc" },
                take: 1,
              },
              _count: {
                select: {
                  messages: true,
                },
              },
            },
            orderBy: [
              { priority: "desc" },
              { createdAt: "desc" },
            ],
            skip: (page - 1) * pageSize,
            take: pageSize,
          }),
          prisma.supportTicket.count({ where }),
        ]),
      "Failed to load support tickets"
    );

    return {
      items: tickets.map((ticket) => ({
        id: ticket.id,
        subject: ticket.subject,
        status: ticket.status,
        priority: ticket.priority,
        customer: ticket.customer,
        order: ticket.order,
        assignee: ticket.assignee,
        messageCount: ticket._count.messages,
        lastMessage: ticket.messages[0]
          ? {
              message: ticket.messages[0].message,
              createdAt: ticket.messages[0].createdAt,
            }
          : null,
        createdAt: ticket.createdAt,
        updatedAt: ticket.updatedAt,
      })),
      total,
      page,
      pageSize,
    };
  }

  async getTicketById(ticketId: string) {
    const ticket = await withDbErrorHandling(
      () =>
        prisma.supportTicket.findUnique({
          where: { id: ticketId },
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                email: true,
                phone: true,
              },
            },
            order: {
              select: {
                id: true,
                orderNumber: true,
                status: true,
              },
            },
            assignee: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
            messages: {
              include: {
                sender: {
                  select: {
                    id: true,
                    name: true,
                    email: true,
                  },
                },
              },
              orderBy: { createdAt: "asc" },
            },
          },
        }),
      "Failed to load ticket"
    );

    if (!ticket) {
      throw new Error("Ticket not found");
    }

    return ticket;
  }

  async createTicket(dto: CreateSupportTicketDto) {
    const ticket = await withDbErrorHandling(
      () =>
        prisma.supportTicket.create({
          data: {
            customerId: dto.customerId,
            orderId: dto.orderId,
            subject: dto.subject,
            description: dto.description,
            priority: dto.priority || SupportTicketPriority.MEDIUM,
          },
          include: {
            customer: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        }),
      "Failed to create ticket"
    );

    return ticket;
  }

  async updateTicket(ticketId: string, dto: UpdateSupportTicketDto) {
    const updateData: any = {};

    if (dto.status) {
      updateData.status = dto.status;
      if (dto.status === SupportTicketStatus.RESOLVED) {
        updateData.resolvedAt = new Date();
      }
    }

    if (dto.priority) {
      updateData.priority = dto.priority;
    }

    if (dto.assignedTo) {
      updateData.assignedTo = dto.assignedTo;
    }

    const ticket = await withDbErrorHandling(
      () =>
        prisma.supportTicket.update({
          where: { id: ticketId },
          data: updateData,
          include: {
            assignee: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        }),
      "Failed to update ticket"
    );

    return ticket;
  }

  async addMessage(ticketId: string, dto: AddSupportMessageDto, senderId?: string) {
    const message = await withDbErrorHandling(
      () =>
        prisma.supportMessage.create({
          data: {
            ticketId,
            senderId: senderId || null,
            message: dto.message,
            isInternal: dto.isInternal || false,
          },
          include: {
            sender: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        }),
      "Failed to add message"
    );

    return message;
  }

  async getSupportStats() {
    const [byStatus, byPriority, openTickets, recentTickets] =
      await withDbErrorHandling(
        () =>
          prisma.$transaction([
            prisma.supportTicket.groupBy({
              by: ["status"],
              _count: true,
            }),
            prisma.supportTicket.groupBy({
              by: ["priority"],
              _count: true,
            }),
            prisma.supportTicket.findMany({
              where: {
                status: {
                  in: [
                    SupportTicketStatus.OPEN,
                    SupportTicketStatus.IN_PROGRESS,
                  ],
                },
              },
              take: 20,
              orderBy: [
                { priority: "desc" },
                { createdAt: "asc" },
              ],
              include: {
                customer: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            }),
            prisma.supportTicket.findMany({
              orderBy: { createdAt: "desc" },
              take: 10,
              include: {
                customer: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            }),
          ]),
        "Failed to load support statistics"
      );

    return {
      byStatus: byStatus.reduce(
        (acc, item) => {
          acc[item.status] = item._count;
          return acc;
        },
        {} as Record<SupportTicketStatus, number>
      ),
      byPriority: byPriority.reduce(
        (acc, item) => {
          acc[item.priority] = item._count;
          return acc;
        },
        {} as Record<SupportTicketPriority, number>
      ),
      openTickets: openTickets.map((t) => ({
        id: t.id,
        subject: t.subject,
        priority: t.priority,
        customer: t.customer,
        createdAt: t.createdAt,
      })),
      recent: recentTickets.map((t) => ({
        id: t.id,
        subject: t.subject,
        status: t.status,
        customer: t.customer,
        createdAt: t.createdAt,
      })),
    };
  }
}

