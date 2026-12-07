import { api } from './client';
import type { Appointment, PaginatedResponse, AppointmentFilters } from './types';

export const appointmentsApi = {
  async create(data: {
    consultantId: string;
    scheduledAt: string;
    timezone: string;
    notes?: string;
  }): Promise<Appointment> {
    return api.post('/appointments', data);
  },

  async findAll(filters: AppointmentFilters = {}): Promise<PaginatedResponse<Appointment>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/appointments?${params.toString()}`);
  },

  async findByConsultant(filters: AppointmentFilters = {}): Promise<PaginatedResponse<Appointment>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/appointments/consultant/my?${params.toString()}`);
  },

  async findById(id: string): Promise<Appointment> {
    return api.get(`/appointments/${id}`);
  },

  async cancel(id: string, reason: string, requestRefund = true): Promise<Appointment> {
    return api.post(`/appointments/${id}/cancel`, { reason, requestRefund });
  },

  async reschedule(id: string, newScheduledAt: string, timezone: string, reason: string): Promise<Appointment> {
    return api.patch(`/appointments/${id}/reschedule`, { newScheduledAt, timezone, reason });
  },
};