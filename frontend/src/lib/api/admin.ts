import { api } from './client';
import type { AdminStats, VerificationQueueItem, AuditLog, PaginatedResponse, KycRecord, KycFilters, KycStats } from './types';

export const adminApi = {
  async getStats(): Promise<AdminStats> {
    return api.get('/admin/stats');
  },

  async getVerificationQueue(filters: { page?: number; limit?: number } = {}): Promise<PaginatedResponse<VerificationQueueItem>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/admin/verification-queue?${params.toString()}`);
  },

  async verifyConsultant(id: string, notes?: string): Promise<void> {
    await api.post(`/admin/consultants/${id}/verify`, { notes });
  },

  async rejectConsultant(id: string, reason: string): Promise<void> {
    await api.post(`/admin/consultants/${id}/reject`, { reason });
  },

  async getAuditLogs(filters: { page?: number; limit?: number; userId?: string; action?: string; entity?: string; fromDate?: string; toDate?: string } = {}): Promise<PaginatedResponse<AuditLog>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/admin/audit-logs?${params.toString()}`);
  },

  // KYC Management
  async listKycRecords(filters: KycFilters = {}): Promise<PaginatedResponse<KycRecord>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/admin/kyc?${params.toString()}`);
  },

  async getKycStats(): Promise<KycStats> {
    return api.get('/admin/kyc/stats');
  },

  async getKycRecordById(id: string): Promise<KycRecord> {
    return api.get(`/admin/kyc/${id}`);
  },

  async approveKycRecord(id: string, reviewNotes?: string): Promise<KycRecord> {
    return api.post(`/admin/kyc/${id}/approve`, { reviewNotes });
  },

  async rejectKycRecord(id: string, reviewNotes: string): Promise<KycRecord> {
    return api.post(`/admin/kyc/${id}/reject`, { reviewNotes });
  },
};