import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Handlebars from 'handlebars';
import * as fs from 'fs';
import * as path from 'path';

export interface TemplateData {
  platformName?: string;
  frontendUrl?: string;
  currentYear?: number;
  firstName?: string;
  email?: string;
  // Welcome
  // Password reset
  resetUrl?: string;
  expiryHours?: number;
  // Appointment
  consultantName?: string;
  consultantSpecialty?: string;
  appointmentDate?: string;
  appointmentTime?: string;
  timezone?: string;
  duration?: number;
  appointmentType?: string;
  meetingUrl?: string;
  appointmentId?: string;
  timeUntilAppointment?: string;
  // Booking confirmation
  paymentRequired?: boolean;
  amount?: string;
  currency?: string;
  // Payment receipt
  transactionId?: string;
  paymentDate?: string;
  status?: string;
  paymentMethod?: string;
  paymentId?: string;
}

@Injectable()
export class TemplateService {
  private templates: Map<string, HandlebarsTemplateDelegate> = new Map();
  private templatesPath: string;

  constructor(private config: ConfigService) {
    this.templatesPath = path.join(process.cwd(), 'src/modules/notifications/templates');
    this.loadTemplates();
  }

  private loadTemplates() {
    const templateFiles = [
      'welcome.hbs',
      'password-reset.hbs',
      'appointment-reminder.hbs',
      'booking-confirmation.hbs',
      'payment-receipt.hbs',
      'appointment-reminder-sms.hbs',
      'booking-confirmation-sms.hbs',
      'payment-receipt-sms.hbs',
    ];

    for (const file of templateFiles) {
      const filePath = path.join(this.templatesPath, file);
      if (fs.existsSync(filePath)) {
        const source = fs.readFileSync(filePath, 'utf-8');
        const template = Handlebars.compile(source);
        const name = file.replace('.hbs', '');
        this.templates.set(name, template);
      }
    }
  }

  getDefaultData(): Partial<TemplateData> {
    return {
      platformName: this.config.get<string>('app.name') || 'Consultancy Platform',
      frontendUrl: this.config.get<string>('app.frontendUrl') || 'http://localhost:3000',
      currentYear: new Date().getFullYear(),
    };
  }

  render(templateName: string, data: TemplateData): string {
    const template = this.templates.get(templateName);
    if (!template) {
      throw new Error(`Template "${templateName}" not found`);
    }

    const mergedData = { ...this.getDefaultData(), ...data };
    return template(mergedData);
  }

  renderWelcome(data: TemplateData): string {
    return this.render('welcome', data);
  }

  renderPasswordReset(data: TemplateData): string {
    return this.render('password-reset', data);
  }

  renderAppointmentReminder(data: TemplateData): string {
    return this.render('appointment-reminder', data);
  }

  renderBookingConfirmation(data: TemplateData): string {
    return this.render('booking-confirmation', data);
  }

  renderPaymentReceipt(data: TemplateData): string {
    return this.render('payment-receipt', data);
  }

  // SMS templates
  renderAppointmentReminderSms(data: TemplateData): string {
    return this.render('appointment-reminder-sms', data);
  }

  renderBookingConfirmationSms(data: TemplateData): string {
    return this.render('booking-confirmation-sms', data);
  }

  renderPaymentReceiptSms(data: TemplateData): string {
    return this.render('payment-receipt-sms', data);
  }

  /** Get list of available templates */
  getAvailableTemplates(): string[] {
    return Array.from(this.templates.keys());
  }
}