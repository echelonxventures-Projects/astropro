'use client';

import { createContext, useContext, useEffect, useState, useCallback, type ReactNode } from 'react';
import { useAuth } from './auth-provider';
import { notificationsApi } from '@/lib/api';
import type { Notification } from '@/lib/api/types';
import { toast } from '@/components/ui/use-toast';
import { io, type Socket } from 'socket.io-client';

interface NotificationContextType {
  notifications: Notification[];
  unreadCount: number;
  isConnected: boolean;
  markRead: (id: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isConnected, setIsConnected] = useState(false);
  const [socket, setSocket] = useState<Socket | null>(null);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const data = await notificationsApi.list({ limit: 50 });
      setNotifications(data.items);
      setUnreadCount(data.items.filter((n) => !n.isRead).length);
    } catch (error) {
      console.error('Failed to fetch notifications:', error);
    }
  }, [user]);

  const markRead = async (id: string) => {
    try {
      await notificationsApi.markRead(id);
      setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      setUnreadCount((prev) => Math.max(0, prev - 1));
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    }
  };

  const markAllRead = async () => {
    try {
      await notificationsApi.markAllRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (error) {
      console.error('Failed to mark all notifications as read:', error);
    }
  };

  useEffect(() => {
    if (!authLoading && user) {
      fetchNotifications();

      // Connect to the socket.io gateway for real-time notifications.
      // Auth: the access_token httpOnly cookie is sent automatically with the
      // handshake because withCredentials is true; the gateway verifies it.
      const wsUrl = process.env.NEXT_PUBLIC_WS_URL || 'http://localhost:3001';
      const ws = io(`${wsUrl}/realtime`, { withCredentials: true, transports: ['websocket', 'polling'] });

      ws.on('connect', () => setIsConnected(true));

      ws.on('notification', (notification: Notification) => {
        setNotifications((prev) => [notification, ...prev]);
        setUnreadCount((prev) => prev + 1);
        toast({ title: notification.title, description: notification.body });
      });

      ws.on('disconnect', () => setIsConnected(false));
      ws.on('connect_error', () => setIsConnected(false));

      setSocket(ws);

      return () => {
        ws.disconnect();
      };
    }
  }, [user, authLoading, fetchNotifications]);

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, isConnected, markRead, markAllRead, refreshNotifications: fetchNotifications }}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications() {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotifications must be used within a NotificationProvider');
  }
  return context;
}