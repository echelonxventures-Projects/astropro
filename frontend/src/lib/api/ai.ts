import { api } from './client';
import type { AiSession, AiMessage, PaginatedResponse, CreateSessionDto, SendMessageDto } from './types';

export const aiApi = {
  async createSession(data: CreateSessionDto): Promise<AiSession> {
    return api.post('/ai/sessions', data);
  },

  async listSessions(filters: { page?: number; limit?: number; domain?: string } = {}): Promise<PaginatedResponse<AiSession>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/ai/sessions?${params.toString()}`);
  },

  async getSession(id: string): Promise<AiSession> {
    return api.get(`/ai/sessions/${id}`);
  },

  async sendMessage(sessionId: string, data: SendMessageDto): Promise<AiMessage> {
    return api.post(`/ai/sessions/${sessionId}/messages`, data);
  },

  async archiveSession(id: string): Promise<void> {
    await api.delete(`/ai/sessions/${id}`);
  },
};