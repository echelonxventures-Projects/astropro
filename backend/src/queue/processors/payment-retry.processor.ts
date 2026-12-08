import { Processor, WorkerHost, OnWorkerEvent } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Injectable, Logger, BadRequestException } from '@nestjs/common';
import { QueueService, PaymentRetryJob } from '../queue.service';
import { PaymentsService } from '../../modules/payments/payments.service';
import { PaymentStatus, PaymentGateway } from '@prisma/client';

@Processor('payment-retry')
@Injectable()
export class PaymentRetryProcessor extends WorkerHost {
  private readonly logger = new Logger(PaymentRetryProcessor.name);
  private readonly maxRetries = 3;
  private readonly baseDelay = 5 * 60 * 1000; // 5 minutes

  constructor(
    private paymentsService: PaymentsService,
  ) {
    super();
  }

  async process(job: Job<PaymentRetryJob>): Promise<void> {
    const { paymentId, attempt } = job.data;

    this.logger.log(`Processing payment retry ${attempt}/${this.maxRetries} for payment ${paymentId}`);

    try {
      const payment = await this.paymentsService.findById(paymentId);

      if (!payment) {
        this.logger.warn(`Payment ${paymentId} not found, skipping retry`);
        return;
      }

      if (payment.status !== PaymentStatus.PENDING && payment.status !== PaymentStatus.FAILED) {
        this.logger.log(`Payment ${paymentId} is no longer in retryable state (${payment.status}), skipping`);
        return;
      }

      if (attempt > this.maxRetries) {
        this.logger.warn(`Max retries exceeded for payment ${paymentId}, marking as failed`);
        await this.paymentsService.updateStatus(paymentId, PaymentStatus.FAILED);
        return;
      }

      // Attempt to retry based on gateway
      let retryResult;
      switch (payment.paymentGateway) {
        case PaymentGateway.STRIPE:
          retryResult = await this.retryStripePayment(payment);
          break;
        case PaymentGateway.RAZORPAY:
          retryResult = await this.retryRazorpayPayment(payment);
          break;
        case PaymentGateway.PAYPAL:
          retryResult = await this.retryPayPalPayment(payment);
          break;
        default:
          throw new BadRequestException(`Unsupported gateway: ${payment.paymentGateway}`);
      }

      if (retryResult.success) {
        this.logger.log(`Payment retry successful for ${paymentId}`);
        await this.paymentsService.updateStatus(paymentId, PaymentStatus.SUCCEEDED, {
          gatewayResponse: retryResult.response,
        });
      } else {
        // Schedule next retry with exponential backoff
        const nextAttempt = attempt + 1;
        const delay = this.baseDelay * Math.pow(2, attempt - 1); // 5min, 10min, 20min

        this.logger.log(`Payment retry failed for ${paymentId}, scheduling attempt ${nextAttempt} in ${delay}ms`);

        // Note: In a real implementation, you'd use QueueService to schedule the next retry
        // For now, we'll just throw to let BullMQ handle retries
        throw new Error(retryResult.error || 'Payment retry failed');
      }
    } catch (error) {
      this.logger.error(`Payment retry failed for ${paymentId}`, error);
      throw error;
    }
  }

  private async retryStripePayment(payment: any): Promise<{ success: boolean; response?: any; error?: string }> {
    try {
      // TODO: Implement actual Stripe retry logic
      // This would use Stripe SDK to retry the payment intent
      this.logger.log(`Retrying Stripe payment ${payment.gatewayPaymentId}`);

      // Placeholder - in real implementation:
      // const paymentIntent = await stripe.paymentIntents.retrieve(payment.gatewayPaymentId);
      // const result = await stripe.paymentIntents.confirm(paymentIntent.id);

      return { success: false, error: 'Stripe retry not implemented' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async retryRazorpayPayment(payment: any): Promise<{ success: boolean; response?: any; error?: string }> {
    try {
      this.logger.log(`Retrying Razorpay payment ${payment.gatewayPaymentId}`);
      return { success: false, error: 'Razorpay retry not implemented' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  private async retryPayPalPayment(payment: any): Promise<{ success: boolean; response?: any; error?: string }> {
    try {
      this.logger.log(`Retrying PayPal payment ${payment.gatewayPaymentId}`);
      return { success: false, error: 'PayPal retry not implemented' };
    } catch (error) {
      return { success: false, error: error.message };
    }
  }

  @OnWorkerEvent('completed')
  onCompleted(job: Job<PaymentRetryJob>) {
    this.logger.debug(`Payment retry completed for payment ${job.data.paymentId}`);
  }

  @OnWorkerEvent('failed')
  onFailed(job: Job<PaymentRetryJob>, error: Error) {
    this.logger.error(`Payment retry failed for payment ${job.data.paymentId}`, error);
  }
}