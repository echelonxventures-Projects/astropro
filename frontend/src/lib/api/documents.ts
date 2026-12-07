import { api } from './client';
import type { Document, PaginatedResponse, DocumentUploadResponse, CdnDownloadUrlResponse } from './types';

export interface PresignedUploadResponse {
  url: string;
  fields: Record<string, string>;
  storageKey: string;
  documentId: string;
}

export const documentsApi = {
  async getPresignedUploadUrl(
    options: { fileName: string; mimeType: string; maxSize: number; appointmentId?: string }
  ): Promise<PresignedUploadResponse> {
    return api.post('/documents/presigned-url', options);
  },

  async confirmUpload(
    documentId: string,
    options: { size: number; checksum: string }
  ): Promise<DocumentUploadResponse> {
    return api.post(`/documents/${documentId}/confirm-upload`, options);
  },

  async upload(file: File, options: { name?: string; appointmentId?: string } = {}): Promise<DocumentUploadResponse> {
    const formData = new FormData();
    formData.append('file', file);
    if (options.name) formData.append('name', options.name);
    if (options.appointmentId) formData.append('appointmentId', options.appointmentId);

    const accessToken = (await import('cookies-next/client')).getCookie('access_token');
    const headers: HeadersInit = {};
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
    const response = await fetch(`${API_URL}/documents/upload`, {
      method: 'POST',
      headers,
      credentials: 'include',
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      const error = new Error(data.message || 'Upload failed') as Error & { status: number; data?: unknown };
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return data.data;
  },

  async list(filters: { page?: number; limit?: number; appointmentId?: string } = {}): Promise<PaginatedResponse<Document>> {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null) {
        params.append(key, String(value));
      }
    });
    return api.get(`/documents?${params.toString()}`);
  },

  async download(id: string): Promise<Blob> {
    const accessToken = (await import('cookies-next/client')).getCookie('access_token');
    const headers: HeadersInit = {};
    if (accessToken) {
      headers['Authorization'] = `Bearer ${accessToken}`;
    }

    const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api/v1';
    const response = await fetch(`${API_URL}/documents/${id}/download`, {
      headers,
      credentials: 'include',
    });

    if (!response.ok) {
      const data = await response.json();
      const error = new Error(data.message || 'Download failed') as Error & { status: number; data?: unknown };
      error.status = response.status;
      error.data = data;
      throw error;
    }

    return response.blob();
  },

  async getDownloadUrl(id: string): Promise<CdnDownloadUrlResponse> {
    return api.get(`/documents/${id}/download-url`);
  },

  async share(id: string, userId: string, accessLevel: 'VIEW' | 'DOWNLOAD'): Promise<void> {
    await api.post(`/documents/${id}/share`, { userId, accessLevel });
  },

  async delete(id: string): Promise<void> {
    await api.delete(`/documents/${id}`);
  },
};