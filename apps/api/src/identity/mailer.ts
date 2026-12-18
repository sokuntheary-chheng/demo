import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

export interface OutgoingMail {
  to: string;
  subject: string;
  body: string;
  link?: string;
}

/** The seam for a real provider (SMTP, Resend): implement this and bind it in IdentityModule. */
export abstract class Mailer {
  abstract send(mail: OutgoingMail): Promise<void>;
}

/** D-34: no email leaves the system. Messages are stored and shown in the in-app dev inbox. */
@Injectable()
export class DevMailer extends Mailer {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async send(mail: OutgoingMail): Promise<void> {
    await this.prisma.devMail.create({
      data: { toEmail: mail.to, subject: mail.subject, body: mail.body, link: mail.link ?? null },
    });
  }
}
