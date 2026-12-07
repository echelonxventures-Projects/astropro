import { api } from './client';
import type { Consultant, PaginatedResponse, ConsultantFilters, ConsultantAvailability } from './types';

// Dashboard types
interface DashboardOverview {
  consultant: {
    id: string;
    verificationStatus: string;
    isAvailable: boolean;
    ratingAvg: number;
    ratingCount: number;
    totalConsultations: number;
    consultationFee: number;
    currency: string;
  };
  appointments: {
    upcoming: number;
    total: number;
    completed: number;
    thisMonth: number;
    lastMonth: number;
    pending: number;
  };
  earnings: {
    total: number;
    thisMonth: number;
    lastMonth: number;
    pending: number;
    currency: string;
  };
  recentReviews: Array<{
    id: string;
    rating: number;
    title: string | null;
    comment: string | null;
    createdAt: string;
    user: {
      firstName: string;
      lastName: string;
      avatarUrl: string | null;
    };
    appointment: {
      scheduledAt: string;
    };
  }>;
}

interface AppointmentFilters {
  page?: number;
  limit?: number;
  status?: string;
  fromDate?: string;
  toDate?: string;
}

interface Appointment {
  id: string;
  bookingReference: string;
  scheduledAt: string;
  durationMinutes: number;
  status: string;
  meetingUrl: string | null;
  amountCharged: number;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
    avatarUrl: string | null;
    timezone: string;
  };
  payment: {
    id: string;
    status: string;
    amount: number;
    consultantEarning: number;
    currency: string;
    paidAt: string;
  } | null;
}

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

  // Consultant Dashboard endpoints
  async getDashboardOverview(): Promise<DashboardOverview> {
    const response = await api.get<{ data: DashboardOverview }>('/consultants/me/dashboard');
    return response.data;
  },

  async getConsultantAppointments(params: AppointmentFilters = {}): Promise<PaginatedResponse<Appointment>> {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        searchParams.append(key, String(value));
      }
    });
    const response = await api.get<{ data: PaginatedResponse<Appointment> }>(`/consultants/me/appointments?${searchParams.toString()}`);
    return response.data;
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