import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { AppointmentsService } from './appointments.service';
import { MeetingService } from './meeting.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { CurrentUser } from '../../common/decorators/current-user.decorator';

@ApiTags('Appointments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('appointments')
export class AppointmentsController {
  constructor(
    private appointmentsService: AppointmentsService,
    private meetingService: MeetingService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Book a new appointment' })
  async create(
    @CurrentUser() user: any,
    @Body() dto: { consultantId: string; scheduledAt: Date; timezone: string; notes?: string },
  ) {
    const appointment = await this.appointmentsService.create(user.id, dto);
    return { data: appointment };
  }

  @Get()
  @ApiOperation({ summary: 'List user appointments' })
  async findAll(
    @CurrentUser() user: any,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('status') status?: string,
    @Query('domain') domain?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const result = await this.appointmentsService.findAll(user.id, {
      page: parseInt(page),
      limit: parseInt(limit),
      status,
      domain,
      fromDate,
      toDate,
    });
    return { data: result };
  }

  @Get('consultant/my')
  @Roles('CONSULTANT', 'SUPER_ADMIN')
  @UseGuards(RolesGuard)
  @ApiOperation({ summary: 'List consultant appointments' })
  async findByConsultant(
    @CurrentUser() user: any,
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('status') status?: string,
    @Query('fromDate') fromDate?: string,
    @Query('toDate') toDate?: string,
  ) {
    const consultant = await this.getConsultantId(user.id);
    const result = await this.appointmentsService.findByConsultant(consultant, {
      page: parseInt(page),
      limit: parseInt(limit),
      status,
      fromDate,
      toDate,
    });
    return { data: result };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get appointment details' })
  async findById(@CurrentUser() user: any, @Param('id') id: string) {
    const appointment = await this.appointmentsService.findById(id, user.id);
    return { data: appointment };
  }

  @Post(':id/cancel')
  @ApiOperation({ summary: 'Cancel an appointment' })
  async cancel(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { reason: string; requestRefund?: boolean },
  ) {
    const result = await this.appointmentsService.cancel(
      id,
      user.id,
      body.reason,
      body.requestRefund ?? true,
    );
    return { data: result };
  }

  @Patch(':id/reschedule')
  @ApiOperation({ summary: 'Reschedule an appointment' })
  async reschedule(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { newScheduledAt: Date; timezone: string; reason: string },
  ) {
    const result = await this.appointmentsService.reschedule(
      id,
      user.id,
      new Date(body.newScheduledAt),
      body.timezone,
      body.reason,
    );
    return { data: result };
  }

  @Get(':id/documents')
  @ApiOperation({ summary: 'Get documents for an appointment' })
  async getDocuments(@Param('id') id: string) {
    // Delegated to documents module
    return { data: { items: [] } };
  }

  @Get('meeting/:id')
  @ApiOperation({ summary: 'Get meeting info for appointment' })
  async getMeetingInfo(@CurrentUser() user: any, @Param('id') id: string) {
    const appointment = await this.appointmentsService.findById(id, user.id);

    if (!appointment.meetingUrl) {
      return { data: { meetingUrl: null, hostUrl: null } };
    }

    // Extract meeting ID from Daily.co URL
    const meetingUrl = appointment.meetingUrl;
    const urlParts = meetingUrl.split('/');
    const meetingId = urlParts[urlParts.length - 1].split('?')[0];

    const meetingInfo = await this.meetingService.getMeetingInfo(meetingId);

    // Generate host URL if user is consultant
    const consultant = await this.appointmentsService.findConsultantByUserId(user.id);
    let hostUrl: string | null = null;
    if (consultant && consultant.id === appointment.consultantId) {
      const meetingParams = {
        consultantId: appointment.consultantId,
        userId: appointment.userId,
        scheduledAt: appointment.scheduledAt,
        durationMinutes: appointment.durationMinutes,
        timezone: appointment.timezoneUser,
      };
      const result = await this.meetingService.createMeeting(meetingParams);
      hostUrl = result.hostUrl ?? null;
    }

    return { data: { meetingUrl, hostUrl, meetingInfo } };
  }

  private async getConsultantId(userId: string): Promise<string> {
    const consultant = await this.appointmentsService.findConsultantByUserId(userId);
    return consultant.id;
  }
}
