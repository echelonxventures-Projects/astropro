import { api } from './client';
import type { Payment, PaginatedResponse, CreatePaymentIntentDto, ConfirmPaymentDto } from './types';

export const paymentsApi = {
  async createIntent(data: CreatePaymentIntentDto): Promise<{
    clientSecret: string;
    orderId?: string; // Razorpay order_id (backend returns this for RAZORPAY gateway)
    paymentId: string;
    gateway: 'STRIPE' | 'RAZORPAY';
  }> {
    return api.post('/payments/intent', data);
  },

  async confirm(id: string, data: ConfirmPaymentDto): Promise<Payment> {
    return api.post(`/payments/${id}/confirm`, data);
  },

  async myPayments(filters: { page?: number; limit?: number; status?: string } = {}): Promise<PaginatedResponse<Payment>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/payments/my?${params.toString()}`);
  },

  async allPayments(filters: { page?: number; limit?: number; status?: string } = {}): Promise<PaginatedResponse<Payment>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/payments?${params.toString()}`);
  },

  async refund(id: string, reason: string): Promise<Payment> {
    return api.post(`/payments/${id}/refund`, { reason });
  },
};