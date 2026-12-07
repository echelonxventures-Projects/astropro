import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedUser } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '@prisma/client';
import { NotificationsService } from './notifications.service';
import { ListNotificationsQueryDto, SendNotificationDto } from './dto/notification.dto';

@ApiTags('notifications')
@Controller('notifications')
@UseGuards(RolesGuard)
@ApiBearerAuth()
export class NotificationsController {
  constructor(private readonly notificationsService: NotificationsService) {}

  @Get()
  @ApiOperation({ summary: 'List my notifications' })
  list(@Req() req: { user: AuthenticatedUser }, @Query() query: ListNotificationsQueryDto) {
    return this.notificationsService.listUserNotifications(req.user.id, query);
  }

  @Get('channels')
  @ApiOperation({ summary: 'Which delivery channels are configured on this server' })
  channels() {
    return { channels: this.notificationsService.availableChannels };
  }

  @Patch(':id/read')
  @ApiOperation({ summary: 'Mark one notification as read' })
  markRead(@Req() req: { user: AuthenticatedUser }, @Param('id') id: string) {
    return this.notificationsService.markRead(req.user.id, id);
  }

  @Patch('read-all')
  @ApiOperation({ summary: 'Mark all my notifications as read' })
  markAllRead(@Req() req: { user: AuthenticatedUser }) {
    return this.notificationsService.markAllRead(req.user.id);
  }

  @Post('send')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Send a notification to a user (admin)' })
  send(@Body() dto: SendNotificationDto) {
    return this.notificationsService.send(dto);
  }
}