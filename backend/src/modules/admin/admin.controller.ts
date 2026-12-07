import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole } from '@prisma/client';
import { AdminService } from './admin.service';

@ApiTags('admin')
@Controller('admin')
@UseGuards(RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Platform overview counters and revenue' })
  overview() {
    return this.adminService.getOverview();
  }

  @Get('appointments/trend')
  @ApiOperation({ summary: 'Appointment counts by status for the last N days' })
  trend(@Query('days') days?: string) {
    return this.adminService.getAppointmentTrend(parseInt(days ?? '30', 10) || 30);
  }

  @Get('revenue/breakdown')
  @ApiOperation({ summary: 'Revenue grouped by domain and payment status' })
  revenueBreakdown() {
    return this.adminService.getRevenueBreakdown();
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Recent audit trail entries' })
  auditLogs(@Query('limit') limit?: string) {
    return this.adminService.getRecentAuditLogs(parseInt(limit ?? '50', 10) || 50);
  }

  @Get('verifications/pending')
  @ApiOperation({ summary: 'Consultants awaiting verification' })
  pendingVerifications(@Query('limit') limit?: string) {
    return this.adminService.getPendingVerifications(parseInt(limit ?? '20', 10) || 20);
  }
}