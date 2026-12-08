import { Controller, Get, Post, Patch, Delete, Query, Param, Body, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiParam, ApiBody } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole, UserStatus, PaymentStatus, PaymentGateway, PaymentType, PayoutStatus } from '@prisma/client';
import { AdminService } from './admin.service';
import { Prisma } from '@prisma/client';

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

  // ============================================
  // Payment/Refund Management
  // ============================================

  @Get('payments')
  @ApiOperation({ summary: 'List payments with pagination and filters' })
  listPayments(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: PaymentStatus,
    @Query('gateway') gateway?: PaymentGateway,
    @Query('type') type?: PaymentType,
    @Query('userId') userId?: string,
    @Query('consultantId') consultantId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.adminService.listPayments({
      page: parseInt(page ?? '1', 10),
      limit: parseInt(limit ?? '20', 10),
      search,
      status,
      gateway,
      type,
      userId,
      consultantId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      sortBy,
      sortOrder,
    });
  }

  @Get('payments/:id')
  @ApiOperation({ summary: 'Get payment by ID with full details' })
  @ApiParam({ name: 'id', description: 'Payment UUID' })
  getPaymentById(@Param('id') id: string) {
    return this.adminService.getPaymentById(id);
  }

  @Post('payments/:id/refund')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin-initiated refund for a succeeded payment' })
  @ApiParam({ name: 'id', description: 'Payment UUID' })
  @ApiBody({ schema: { properties: { reason: { type: 'string', example: 'Customer requested refund' } } } })
  refundPayment(
    @Param('id') id: string,
    @Body('reason') reason: string,
    @Req() req: any,
  ) {
    return this.adminService.refundPayment(id, reason, req.user.id);
  }

  @Get('revenue/trend')
  @ApiOperation({ summary: 'Revenue analytics - daily totals for the last N days' })
  revenueTrend(@Query('days') days?: string) {
    return this.adminService.getRevenueTrend(parseInt(days ?? '30', 10) || 30);
  }

  @Get('payments/stats/gateway')
  @ApiOperation({ summary: 'Payment statistics by gateway' })
  paymentGatewayStats() {
    return this.adminService.getPaymentGatewayStats();
  }

  // ============================================
  // Revenue Analytics (Phase 1 Task 4)
  // ============================================

  @Get('revenue/by-domain')
  @ApiOperation({ summary: 'Revenue breakdown by domain (appointment category)' })
  revenueByDomain(@Query('days') days?: string) {
    return this.adminService.getRevenueByDomain(parseInt(days ?? '30', 10) || 30);
  }

  @Get('revenue/by-type')
  @ApiOperation({ summary: 'Revenue breakdown by payment type' })
  revenueByType(@Query('days') days?: string) {
    return this.adminService.getRevenueByType(parseInt(days ?? '30', 10) || 30);
  }

  @Get('revenue/top-consultants')
  @ApiOperation({ summary: 'Top consultants by revenue' })
  topConsultantsByRevenue(
    @Query('limit') limit?: string,
    @Query('days') days?: string,
  ) {
    return this.adminService.getTopConsultantsByRevenue(
      parseInt(limit ?? '10', 10) || 10,
      parseInt(days ?? '30', 10) || 30,
    );
  }

  @Get('revenue/comparison')
  @ApiOperation({ summary: 'Revenue comparison: current period vs previous period' })
  revenueComparison(@Query('days') days?: string) {
    return this.adminService.getRevenueComparison(parseInt(days ?? '30', 10) || 30);
  }

  @Get('revenue/metrics')
  @ApiOperation({ summary: 'Average order value and related metrics' })
  revenueMetrics(@Query('days') days?: string) {
    return this.adminService.getRevenueMetrics(parseInt(days ?? '30', 10) || 30);
  }

  @Get('revenue/monthly-trend')
  @ApiOperation({ summary: 'Monthly revenue trend for the last N months' })
  monthlyRevenueTrend(@Query('months') months?: string) {
    return this.adminService.getMonthlyRevenueTrend(parseInt(months ?? '12', 10) || 12);
  }

  // ============================================
  // Consultant Payout Management (Phase 1 Task 5)
  // ============================================

  @Get('payouts')
  @ApiOperation({ summary: 'List consultant payouts with pagination and filters' })
  listPayouts(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: PayoutStatus,
    @Query('consultantId') consultantId?: string,
    @Query('startDate') startDate?: string,
    @Query('endDate') endDate?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.adminService.listPayouts({
      page: parseInt(page ?? '1', 10),
      limit: parseInt(limit ?? '20', 10),
      status,
      consultantId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      sortBy,
      sortOrder,
    });
  }

  @Get('payouts/:id')
  @ApiOperation({ summary: 'Get payout by ID with full details' })
  @ApiParam({ name: 'id', description: 'Payout UUID' })
  getPayoutById(@Param('id') id: string) {
    return this.adminService.getPayoutById(id);
  }

  @Post('payouts/:id/process')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin approves/processes a requested payout' })
  @ApiParam({ name: 'id', description: 'Payout UUID' })
  processPayout(@Param('id') id: string, @Req() req: any) {
    return this.adminService.processPayout(id, req.user.id);
  }

  @Post('payouts/:id/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin marks a payout as completed (funds transferred)' })
  @ApiParam({ name: 'id', description: 'Payout UUID' })
  completePayout(@Param('id') id: string, @Req() req: any) {
    return this.adminService.completePayout(id, req.user.id);
  }

  @Post('payouts/:id/cancel')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin cancels a payout' })
  @ApiParam({ name: 'id', description: 'Payout UUID' })
  @ApiBody({ schema: { properties: { reason: { type: 'string', example: 'Bank details incorrect' } } } })
  cancelPayout(@Param('id') id: string, @Body('reason') reason: string, @Req() req: any) {
    return this.adminService.cancelPayout(id, reason, req.user.id);
  }

  @Post('payouts/initiate')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin initiates a payout for a consultant (manual payout)' })
  @ApiBody({
    schema: {
      properties: {
        consultantId: { type: 'string', example: 'consultant-uuid' },
        amount: { type: 'number', example: 500.00 },
        currency: { type: 'string', example: 'USD' },
        bankDetails: { type: 'object', example: { accountName: 'John Doe', accountNumber: '****1234', bankName: 'Bank', ifscCode: 'BANK0001234' } },
      },
      required: ['consultantId', 'amount', 'currency', 'bankDetails'],
    },
  })
  initiatePayout(
    @Body('consultantId') consultantId: string,
    @Body('amount') amount: number,
    @Body('currency') currency: string,
    @Body('bankDetails') bankDetails: Record<string, any>,
    @Req() req: any,
  ) {
    return this.adminService.initiatePayout(consultantId, amount, currency, bankDetails, req.user.id);
  }

  @Get('payouts/stats/summary')
  @ApiOperation({ summary: 'Payout statistics/summary' })
  payoutStats() {
    return this.adminService.getPayoutStats();
  }

  @Get('consultants/:id/available-earnings')
  @ApiOperation({ summary: 'Consultant earnings available for payout' })
  @ApiParam({ name: 'id', description: 'Consultant UUID' })
  consultantAvailableEarnings(@Param('id') id: string) {
    return this.adminService.getConsultantAvailableEarnings(id);
  }

  // ============================================
  // Platform Settings Management
  // ============================================

  @Get('settings')
  @ApiOperation({ summary: 'Get all platform settings (admin view - includes private settings)' })
  getAllSettings() {
    return this.adminService.getAllSettings();
  }

  @Get('settings/public')
  @ApiOperation({ summary: 'Get public platform settings (for frontend)' })
  getPublicSettings() {
    return this.adminService.getPublicSettings();
  }

  @Get('settings/:key')
  @ApiOperation({ summary: 'Get a single setting by key' })
  @ApiParam({ name: 'key', description: 'Setting key' })
  getSettingByKey(@Param('key') key: string) {
    return this.adminService.getSettingByKey(key);
  }

  @Post('settings')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Create or update a platform setting' })
  @ApiBody({
    schema: {
      properties: {
        key: { type: 'string', example: 'feature.enable_ai_chat' },
        value: { type: 'object', description: 'JSON value', example: { enabled: true } },
        description: { type: 'string', example: 'Enable AI chat feature' },
        isPublic: { type: 'boolean', example: false },
      },
      required: ['key', 'value'],
    },
  })
  upsertSetting(
    @Body('key') key: string,
    @Body('value') value: Prisma.InputJsonValue,
    @Body('description') description?: string,
    @Body('isPublic') isPublic?: string,
  ) {
    return this.adminService.upsertSetting(key, value, description, isPublic);
  }

  @Patch('settings/:key')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update a platform setting' })
  @ApiParam({ name: 'key', description: 'Setting key' })
  @ApiBody({
    schema: {
      properties: {
        value: { type: 'object', description: 'JSON value', example: { enabled: false } },
        description: { type: 'string', example: 'Disable AI chat feature' },
        isPublic: { type: 'boolean', example: false },
      },
    },
  })
  updateSetting(
    @Param('key') key: string,
    @Body('value') value: Prisma.InputJsonValue,
    @Body('description') description?: string,
    @Body('isPublic') isPublic?: string,
  ) {
    return this.adminService.updateSetting(key, value, description, isPublic);
  }

  @Delete('settings/:key')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a platform setting' })
  @ApiParam({ name: 'key', description: 'Setting key' })
  deleteSetting(@Param('key') key: string) {
    return this.adminService.deleteSetting(key);
  }

  @Post('settings/bulk')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Bulk upsert platform settings' })
  @ApiBody({
    schema: {
      type: 'array',
      items: {
        properties: {
          key: { type: 'string', example: 'feature.enable_ai_chat' },
          value: { type: 'object', description: 'JSON value', example: { enabled: true } },
          description: { type: 'string', example: 'Enable AI chat feature' },
          isPublic: { type: 'boolean', example: false },
        },
        required: ['key', 'value'],
      },
    },
  })
  bulkUpsertSettings(@Body() settings: Array<{ key: string; value: Prisma.InputJsonValue; description?: string; isPublic?: boolean }>) {
    return this.adminService.bulkUpsertSettings(settings);
  }

  @Post('settings/initialize')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Initialize default platform settings if they don\'t exist' })
  initializeDefaultSettings() {
    return this.adminService.initializeDefaultSettings();
  }
}