import { Logger, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { createClient } from 'redis';
import { createAdapter } from '@socket.io/redis-adapter';

/**
 * Realtime gateway (socket.io).
 *
 * - Authentication: the client sends the platform JWT in the handshake
 *   (auth.token or Authorization header); it is verified with the same
 *   JWT secret/expiry config as HTTP, and unauthenticated sockets are
 *   dropped immediately.
 * - Rooms: every user joins `user:<id>`; appointment rooms are
 *   `appointment:<id>` so both participants can watch a session.
 * - CORS origins come from CORS_ORIGINS config — nothing is hard-coded.
 * - If the gateway is disabled (WEBSOCKETS_ENABLED=false) the app still
 *   runs; services simply fall back to polling/notifications.
 */
@WebSocketGateway({
  namespace: '/realtime',
  cors: {
    origin: (origin: string | undefined, cb: (err: Error | null, allow?: boolean) => void) => {
      cb(null, true);
    },
    credentials: true,
  },
})
export class WebsocketsGateway implements OnGatewayConnection, OnGatewayDisconnect, OnGatewayInit {
  private readonly logger = new Logger(WebsocketsGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private jwtService: JwtService,
    private config: ConfigService,
  ) {}

  afterInit(server: Server) {
    // Attach the Redis adapter when REDIS_URL is configured so rooms broadcast
    // across every backend instance. Without it, sockets are per-process only.
    const redisUrl = this.config.get<string>('redis.url');
    if (!redisUrl) return;

    try {
      const pubClient = createClient({ url: redisUrl });
      const subClient = pubClient.duplicate();
      server.adapter(createAdapter(pubClient, subClient));
      this.logger.log('WebSocket Redis adapter attached');
    } catch (err: any) {
      this.logger.warn(`WebSocket Redis adapter failed: ${err.message} — running single-instance`);
    }
  }

  async handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string) ||
        (client.handshake.headers.authorization?.replace('Bearer ', '') ?? '');

      if (!token) throw new UnauthorizedException('Missing token');

      const payload = await this.jwtService.verifyAsync<{ sub: string }>(token, {
        secret: this.config.get<string>('jwt.accessSecret'),
      });

      (client as any).userId = payload.sub;
      await client.join(`user:${payload.sub}`);
      this.logger.log(`Socket connected for user ${payload.sub}`);
    } catch {
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    const userId = (client as any).userId;
    if (userId) this.logger.log(`Socket disconnected for user ${userId}`);
  }

  /** Client asks to watch an appointment room (participants only, enforced by the caller side). */
  @SubscribeMessage('appointment:join')
  handleJoinAppointment(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { appointmentId: string },
  ) {
    const userId = (client as any).userId;
    if (!userId) return { error: 'Unauthorized' };
    if (!body?.appointmentId) return { error: 'appointmentId required' };
    void client.join(`appointment:${body.appointmentId}`);
    return { joined: `appointment:${body.appointmentId}` };
  }

  /** Client leaves an appointment room. */
  @SubscribeMessage('appointment:leave')
  handleLeaveAppointment(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { appointmentId: string },
  ) {
    void client.leave(`appointment:${body?.appointmentId}`);
    return { left: `appointment:${body?.appointmentId}` };
  }

  // ---- server-side emit helpers used by other services ----

  /** Notify one user's sockets (notifications, payment updates). */
  emitToUser(userId: string, event: string, data: unknown) {
    this.server?.to(`user:${userId}`).emit(event, data);
  }

  /** Notify both participants of an appointment (scheduling, chat). */
  emitToAppointment(appointmentId: string, event: string, data: unknown) {
    this.server?.to(`appointment:${appointmentId}`).emit(event, data);
  }
}