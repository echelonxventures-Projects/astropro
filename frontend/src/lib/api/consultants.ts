import { api } from './client';
import type { Consultant, PaginatedResponse, ConsultantFilters, ConsultantAvailability } from './types';

export const consultantsApi = {
  async findAll(filters: ConsultantFilters = {}): Promise<PaginatedResponse<Consultant>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/consultants?${params.toString()}`);
  },

  async findById(id: string): Promise<Consultant> {
    return api.get(`/consultants/${id}`);
  },

  async getAvailability(
    id: string,
    startDate: string,
    endDate: string,
    userTimezone = 'UTC'
  ): Promise<ConsultantAvailability> {
    const params = new URLSearchParams({
      startDate,
      endDate,
      userTimezone,
    });
    return api.get(`/consultants/${id}/availability?${params.toString()}`);
  },

  async create(data: {
    displayName: string;
    bio: string;
    domain: 'LEGAL' | 'ASTROLOGY' | 'MEDICAL' | 'EDUCATION';
    specialties: string[];
    languages: string[];
    pricePerMinute: number;
    currency: string;
    timezone: string;
    documents?: string[];
  }): Promise<{ id: string; verificationStatus: string; message: string }> {
    return api.post('/consultants', data);
  },

  async update(id: string, data: Partial<{
    displayName: string;
    bio: string;
    specialties: string[];
    languages: string[];
    pricePerMinute: number;
    currency: string;
    timezone: string;
    avatarUrl: string;
  }>): Promise<Consultant> {
    return api.patch(`/consultants/me`, data);
  },

  async updateAvailability(
    id: string,
    availability: Array<{
      dayOfWeek: number;
      startTime: string;
      endTime: string;
    }>,
    exceptions: Array<{
      date: string;
      isAvailable: boolean;
      reason?: string;
    }>
  ): Promise<void> {
    await api.patch('/consultants/me/availability', { availability, exceptions });
  },

  // Admin endpoints
  async getPending(filters: { page?: number; limit?: number } = {}): Promise<PaginatedResponse<Consultant>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/consultants/pending?${params.toString()}`);
  },

  async verify(id: string, notes?: string): Promise<Consultant> {
    return api.post(`/consultants/${id}/verify`, { notes });
  },

  async reject(id: string, reason: string): Promise<Consultant> {
    return api.post(`/consultants/${id}/reject`, { reason });
  },
};