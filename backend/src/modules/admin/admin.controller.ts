import { Controller, Get, Post, Patch, Delete, Query, Param, Body, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiParam, ApiBody } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole, UserStatus } from '@prisma/client';
import { AdminService } from './admin.service';

@ApiTags('admin')
@Controller('admin')
@UseGuards(RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
@ApiBearerAuth()
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  // ============================================
  // Platform Overview & Analytics
  // ============================================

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

  // ============================================
  // User Management
  // ============================================

  @Get('users')
  @ApiOperation({ summary: 'List users with pagination and filters' })
  listUsers(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('role') role?: UserRole,
    @Query('status') status?: UserStatus,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.adminService.listUsers({
      page: parseInt(page ?? '1', 10),
      limit: parseInt(limit ?? '20', 10),
      search,
      role,
      status,
      sortBy,
      sortOrder,
    });
  }

  @Get('users/:id')
  @ApiOperation({ summary: 'Get user by ID with full details' })
  @ApiParam({ name: 'id', description: 'User UUID' })
  getUserById(@Param('id') id: string) {
    return this.adminService.getUserById(id);
  }

  @Patch('users/:id/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update user status (ban/suspend/activate)' })
  @ApiParam({ name: 'id', description: 'User UUID' })
  @ApiBody({ schema: { properties: { status: { enum: Object.values(UserStatus), example: UserStatus.SUSPENDED } } } })
  updateUserStatus(
    @Param('id') id: string,
    @Body('status') status: UserStatus,
    @Req() req: any,
  ) {
    return this.adminService.updateUserStatus(id, status, req.user.id);
  }

  @Post('users/:id/impersonate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Impersonate user - generates short-lived JWT token' })
  @ApiParam({ name: 'id', description: 'User UUID' })
  impersonateUser(@Param('id') id: string, @Req() req: any) {
    return this.adminService.impersonateUser(id, req.user.id);
  }

  @Delete('users/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Soft delete user (mark as deleted)' })
  @ApiParam({ name: 'id', description: 'User UUID' })
  deleteUser(@Param('id') id: string, @Req() req: any) {
    return this.adminService.deleteUser(id, req.user.id);
  }
}