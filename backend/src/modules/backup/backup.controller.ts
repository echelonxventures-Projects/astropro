import { Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiQuery } from '@nestjs/swagger';
import { BackupVerificationService, BackupVerificationResult } from './backup-verification.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';

@ApiTags('Admin - Backup Verification')
@ApiBearerAuth()
@Controller('admin/backup')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('SUPER_ADMIN')
export class BackupController {
  constructor(private backupService: BackupVerificationService) {}

  @Get('verify')
  @ApiOperation({ summary: 'Get latest backup verification result' })
  @ApiResponse({ status: 200, description: 'Latest verification result', type: Object })
  async getLatestVerification(): Promise<BackupVerificationResult | null> {
    return this.backupService.getLatestResult();
  }

  @Get('verify/history')
  @ApiOperation({ summary: 'Get backup verification history' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Number of results to return (default: 50)' })
  @ApiResponse({ status: 200, description: 'Verification history', type: [Object] })
  async getVerificationHistory(@Query('limit') limit?: number): Promise<BackupVerificationResult[]> {
    return this.backupService.getHistory(limit || 50);
  }

  @Get('verify/stats')
  @ApiOperation({ summary: 'Get backup verification statistics' })
  @ApiResponse({ status: 200, description: 'Verification statistics', type: Object })
  async getVerificationStats(): Promise<{
    totalVerifications: number;
    successfulVerifications: number;
    failedVerifications: number;
    successRate: number;
    avgDurationMs: number;
    lastVerification: BackupVerificationResult | null;
  }> {
    return this.backupService.getStats();
  }

  @Post('verify/trigger')
  @ApiOperation({ summary: 'Manually trigger backup verification' })
  @ApiResponse({ status: 200, description: 'Verification result', type: Object })
  async triggerVerification(): Promise<BackupVerificationResult | null> {
    return this.backupService.triggerVerification();
  }

  @Get('health')
  @ApiOperation({ summary: 'Get backup verification health status' })
  @ApiResponse({ status: 200, description: 'Health status', type: Object })
  async healthCheck(): Promise<{
    status: 'healthy' | 'degraded' | 'unhealthy';
    lastVerification: BackupVerificationResult | null;
    stats: {
      totalVerifications: number;
      successfulVerifications: number;
      failedVerifications: number;
      successRate: number;
      avgDurationMs: number;
      lastVerification: BackupVerificationResult | null;
    };
  }> {
    return this.backupService.healthCheck();
  }
}