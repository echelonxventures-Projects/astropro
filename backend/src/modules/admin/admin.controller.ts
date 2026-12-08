import { Controller, Get, Post, Patch, Delete, Query, Param, Body, Req, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags, ApiParam, ApiBody, ApiQuery } from '@nestjs/swagger';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { UserRole, UserStatus, PaymentStatus, PaymentGateway, PaymentType, PayoutStatus, KycStatus, KycDocumentType } from '@prisma/client';
import { AdminService } from './admin.service';
import { Prisma } from '@prisma/client';
import { TemplateService } from '../notifications/templates/template.service';

@ApiTags('admin')
@Controller('admin')
@UseGuards(RolesGuard)
@Roles(UserRole.SUPER_ADMIN)
@ApiBearerAuth()
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly templateService: TemplateService,
  ) {}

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

  // ============================================
  // KYC Management (Phase 3 Task 5)
  // ============================================

  @Get('kyc')
  @ApiOperation({ summary: 'List KYC records with pagination and filters' })
  @ApiQuery({ name: 'page', required: false, type: Number, description: 'Page number (default: 1)' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Items per page (default: 20, max: 100)' })
  @ApiQuery({ name: 'status', required: false, enum: KycStatus, description: 'Filter by KYC status' })
  @ApiQuery({ name: 'documentType', required: false, enum: KycDocumentType, description: 'Filter by document type' })
  @ApiQuery({ name: 'userId', required: false, type: String, description: 'Filter by user ID' })
  @ApiQuery({ name: 'sortBy', required: false, type: String, description: 'Sort field (default: createdAt)' })
  @ApiQuery({ name: 'sortOrder', required: false, enum: ['asc', 'desc'], description: 'Sort order (default: desc)' })
  listKycRecords(
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('status') status?: KycStatus,
    @Query('documentType') documentType?: KycDocumentType,
    @Query('userId') userId?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortOrder') sortOrder?: 'asc' | 'desc',
  ) {
    return this.adminService.listKycRecords({
      page: parseInt(page ?? '1', 10),
      limit: parseInt(limit ?? '20', 10),
      status,
      documentType,
      userId,
      sortBy,
      sortOrder,
    });
  }

  @Get('kyc/stats')
  @ApiOperation({ summary: 'KYC statistics/summary' })
  kycStats() {
    return this.adminService.getKycStats();
  }

  @Get('kyc/:id')
  @ApiOperation({ summary: 'Get KYC record by ID with full details' })
  @ApiParam({ name: 'id', description: 'KYC record UUID' })
  getKycRecordById(@Param('id') id: string) {
    return this.adminService.getKycRecordById(id);
  }

  @Post('kyc/:id/approve')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin approves a KYC record' })
  @ApiParam({ name: 'id', description: 'KYC record UUID' })
  @ApiBody({ schema: { properties: { reviewNotes: { type: 'string', example: 'Documents verified successfully' } } } })
  approveKycRecord(
    @Param('id') id: string,
    @Body('reviewNotes') reviewNotes: string,
    @Req() req: any,
  ) {
    return this.adminService.approveKycRecord(id, req.user.id, reviewNotes);
  }

  @Post('kyc/:id/reject')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Admin rejects a KYC record' })
  @ApiParam({ name: 'id', description: 'KYC record UUID' })
  @ApiBody({ schema: { properties: { reviewNotes: { type: 'string', example: 'Document unclear, please re-upload' } }, required: ['reviewNotes'] } })
  rejectKycRecord(
    @Param('id') id: string,
    @Body('reviewNotes') reviewNotes: string,
    @Req() req: any,
  ) {
    return this.adminService.rejectKycRecord(id, req.user.id, reviewNotes);
  }

  // ============================================
  // Email Template Preview
  // ============================================

  @Get('emails/templates')
  @ApiOperation({ summary: 'List all available email templates' })
  listEmailTemplates() {
    return { templates: this.templateService.getAvailableTemplates() };
  }

  @Get('emails/preview/:templateName')
  @ApiOperation({ summary: 'Preview a specific email template with sample data' })
  @ApiParam({ name: 'templateName', description: 'Template name (e.g., welcome, password-reset, appointment-reminder, booking-confirmation, payment-receipt)' })
  @ApiQuery({ name: 'format', required: false, enum: ['html', 'json'], description: 'Response format: html (default) or json' })
  previewEmailTemplate(
    @Param('templateName') templateName: string,
    @Query('format') format?: 'html' | 'json',
  ) {
    const sampleData = this.getSampleDataForTemplate(templateName);
    const defaultData = this.templateService.getDefaultData();

    try {
      const html = this.templateService.render(templateName, { ...defaultData, ...sampleData });

      if (format === 'json') {
        return { templateName, html, sampleData: { ...defaultData, ...sampleData } };
      }

      // Return raw HTML for direct browser viewing / Litmus testing
      return html;
    } catch (error) {
      throw new Error(`Failed to render template "${templateName}": ${(error as Error).message}`);
    }
  }

  @Get('emails/preview')
  @ApiOperation({ summary: 'Preview all email templates with sample data (for Litmus/Email on Acid testing)' })
  @ApiQuery({ name: 'format', required: false, enum: ['html', 'json'], description: 'Response format: html (default - renders all templates in one page) or json' })
  previewAllEmailTemplates(@Query('format') format?: 'html' | 'json') {
    const templates = this.templateService.getAvailableTemplates();
    const defaultData = this.templateService.getDefaultData();
    const results: Array<{ templateName: string; html: string; sampleData: Record<string, unknown>; error?: string }> = [];

    for (const templateName of templates) {
      // Skip SMS templates
      if (templateName.endsWith('-sms')) continue;

      const sampleData = this.getSampleDataForTemplate(templateName);
      try {
        const html = this.templateService.render(templateName, { ...defaultData, ...sampleData });
        results.push({ templateName, html, sampleData: { ...defaultData, ...sampleData } });
      } catch (error) {
        results.push({
          templateName,
          html: '',
          sampleData: { ...defaultData, ...sampleData },
          error: (error as Error).message,
        });
      }
    }

    if (format === 'json') {
      return { templates: results };
    }

    // Return combined HTML page with all templates for easy testing
    const combinedHtml = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Email Template Preview - All Templates</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 20px; background: #f5f5f5; }
    .container { max-width: 800px; margin: 0 auto; }
    .header { text-align: center; margin-bottom: 40px; padding: 20px; background: #fff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); }
    .header h1 { margin: 0; color: #333; }
    .header p { color: #666; margin: 10px 0 0; }
    .template-card { background: #fff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); margin-bottom: 30px; overflow: hidden; }
    .template-header { padding: 16px 20px; background: #f8f9fa; border-bottom: 1px solid #e9ecef; display: flex; justify-content: space-between; align-items: center; }
    .template-header h2 { margin: 0; font-size: 18px; color: #333; }
    .template-badge { font-size: 12px; padding: 4px 8px; background: #e9ecef; border-radius: 4px; color: #495057; font-family: monospace; }
    .template-preview { padding: 0; }
    .template-preview iframe { width: 100%; border: none; display: block; min-height: 400px; }
    .error { padding: 20px; color: #dc3545; background: #fff5f5; }
    .toc { background: #fff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); padding: 20px; margin-bottom: 30px; position: sticky; top: 20px; }
    .toc h3 { margin: 0 0 16px; }
    .toc ul { list-style: none; padding: 0; margin: 0; }
    .toc li { margin: 8px 0; }
    .toc a { color: #0066cc; text-decoration: none; }
    .toc a:hover { text-decoration: underline; }
    .sms-note { font-size: 14px; color: #6c757d; font-style: italic; }
  </style>
</head>
<body>
  <div class="container">
    <div class="toc">
      <h3>Table of Contents</h3>
      <ul>
        ${results.map((r, i) => `<li><a href="#template-${i}">${r.templateName}</a></li>`).join('')}
      </ul>
      <p class="sms-note">Note: SMS templates are excluded from this preview. Use the individual template endpoint for SMS templates.</p>
    </div>

    <div class="header">
      <h1>Email Template Preview</h1>
      <p>All available email templates rendered with sample data. Use this page for testing in Litmus, Email on Acid, or browser.</p>
      <p><strong>${results.length}</strong> templates • Generated at ${new Date().toISOString()}</p>
    </div>

    ${results.map((r, i) => `
      <div class="template-card" id="template-${i}">
        <div class="template-header">
          <h2>${r.templateName}</h2>
          <span class="template-badge">${r.templateName}.hbs</span>
        </div>
        <div class="template-preview">
          ${r.error ? `<div class="error">Error rendering template: ${r.error}</div>` : r.html}
        </div>
      </div>
    `).join('')}
  </div>
</body>
</html>
    `;

    return combinedHtml;
  }

  private getSampleDataForTemplate(templateName: string): Record<string, unknown> {
    const baseSampleData = {
      firstName: 'John',
      email: 'john.doe@example.com',
      resetUrl: 'https://app.astropro.com/reset-password?token=sample-token-123',
      expiryHours: 24,
      consultantName: 'Dr. Sarah Mitchell',
      consultantSpecialty: 'Vedic Astrology',
      appointmentDate: 'December 15, 2024',
      appointmentTime: '2:00 PM',
      timezone: 'EST',
      duration: 60,
      appointmentType: 'Video Consultation',
      meetingUrl: 'https://meet.astropro.com/room/abc123',
      appointmentId: 'apt_abc123',
      timeUntilAppointment: '24 hours',
      paymentRequired: true,
      amount: '$150.00',
      currency: 'USD',
      transactionId: 'txn_xyz789',
      paymentDate: 'December 10, 2024',
      status: 'Completed',
      paymentMethod: 'Credit Card (Visa **** 4242)',
      paymentId: 'pay_abc123',
    };

    // Template-specific overrides
    switch (templateName) {
      case 'welcome':
        return { ...baseSampleData, firstName: 'John' };
      case 'password-reset':
        return { ...baseSampleData, firstName: 'John', resetUrl: baseSampleData.resetUrl, expiryHours: baseSampleData.expiryHours };
      case 'appointment-reminder':
        return {
          ...baseSampleData,
          firstName: 'John',
          consultantName: baseSampleData.consultantName,
          consultantSpecialty: baseSampleData.consultantSpecialty,
          appointmentDate: baseSampleData.appointmentDate,
          appointmentTime: baseSampleData.appointmentTime,
          timezone: baseSampleData.timezone,
          duration: baseSampleData.duration,
          appointmentType: baseSampleData.appointmentType,
          meetingUrl: baseSampleData.meetingUrl,
          appointmentId: baseSampleData.appointmentId,
          timeUntilAppointment: baseSampleData.timeUntilAppointment,
        };
      case 'booking-confirmation':
        return {
          ...baseSampleData,
          firstName: 'John',
          consultantName: baseSampleData.consultantName,
          consultantSpecialty: baseSampleData.consultantSpecialty,
          appointmentDate: baseSampleData.appointmentDate,
          appointmentTime: baseSampleData.appointmentTime,
          timezone: baseSampleData.timezone,
          duration: baseSampleData.duration,
          appointmentType: baseSampleData.appointmentType,
          meetingUrl: baseSampleData.meetingUrl,
          appointmentId: baseSampleData.appointmentId,
          paymentRequired: baseSampleData.paymentRequired,
          amount: baseSampleData.amount,
          currency: baseSampleData.currency,
        };
      case 'payment-receipt':
        return {
          ...baseSampleData,
          firstName: 'John',
          consultantName: baseSampleData.consultantName,
          appointmentDate: baseSampleData.appointmentDate,
          appointmentTime: baseSampleData.appointmentTime,
          transactionId: baseSampleData.transactionId,
          paymentDate: baseSampleData.paymentDate,
          amount: baseSampleData.amount,
          currency: baseSampleData.currency,
          status: baseSampleData.status,
          paymentMethod: baseSampleData.paymentMethod,
          paymentId: baseSampleData.paymentId,
        };
      default:
        return baseSampleData;
    }
  }
}