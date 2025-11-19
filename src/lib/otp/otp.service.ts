import crypto from "crypto";
import { prisma } from "../prisma";
import { NotificationService } from "../notifications/notification.service";
import { OtpChannel, OtpPurpose } from "@prisma/client";
import * as bcrypt from "bcryptjs";

const OTP_EXPIRY_MINUTES = Number(process.env.OTP_EXPIRY_MINUTES ?? 5);

export interface OtpOptions {
  identifier: string;
  purpose: OtpPurpose;
  channel: OtpChannel;
  userId?: string;
}

export class OtpService {
  constructor(private notificationService = new NotificationService()) {}

  async sendOtp(options: OtpOptions) {
    const code = this.generateOtpCode();
    const codeHash = await bcrypt.hash(code, 10);
    const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

    await prisma.otpToken.create({
      data: {
        identifier: options.identifier.toLowerCase(),
        purpose: options.purpose,
        channel: options.channel,
        userId: options.userId,
        codeHash,
        expiresAt,
      },
    });

    if (options.channel === OtpChannel.EMAIL) {
      await this.notificationService.sendEmail({
        to: options.identifier,
        subject: `${options.purpose} verification code`,
        html: `<p>Your verification code is <strong>${code}</strong>. It expires in ${OTP_EXPIRY_MINUTES} minutes.</p>`,
      });
    } else {
      await this.notificationService.sendSms({
        to: options.identifier,
        message: `Your verification code is ${code}. It expires in ${OTP_EXPIRY_MINUTES} minutes.`,
      });
    }
  }

  async verifyOtp(options: OtpOptions & { code: string }) {
    const token = await prisma.otpToken.findFirst({
      where: {
        identifier: options.identifier.toLowerCase(),
        purpose: options.purpose,
        channel: options.channel,
        consumedAt: null,
        expiresAt: {
          gt: new Date(),
        },
      },
      orderBy: {
        createdAt: "desc",
      },
    });

    if (!token) {
      throw new Error("OTP not found or expired");
    }

    if (!(await bcrypt.compare(options.code, token.codeHash))) {
      await prisma.otpToken.update({
        where: { id: token.id },
        data: {
          attempts: {
            increment: 1,
          },
        },
      });
      throw new Error("Invalid OTP");
    }

    await prisma.otpToken.update({
      where: { id: token.id },
      data: {
        consumedAt: new Date(),
      },
    });

    return token;
  }

  private generateOtpCode() {
    return crypto.randomInt(100000, 999999).toString();
  }
}

