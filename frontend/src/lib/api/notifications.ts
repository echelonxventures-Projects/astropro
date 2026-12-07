import { api } from './client';
import type { Notification, PaginatedResponse, NotificationFilters } from './types';

export const notificationsApi = {
  async list(filters: NotificationFilters = {}): Promise<PaginatedResponse<Notification>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/notifications?${params.toString()}`);
  },

  async markRead(id: string): Promise<void> {
    await api.patch(`/notifications/${id}/read`, {});
  },

  async markAllRead(): Promise<void> {
    await api.patch('/notifications/read-all', {});
  },

  async channels(): Promise<string[]> {
    const response = await api.get<{ channels: string[] }>('/notifications/channels');
    return response.channels;
  },
};