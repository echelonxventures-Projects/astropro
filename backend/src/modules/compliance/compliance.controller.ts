import { Controller, Get, Post, Delete, Body, Req, Res, Query, HttpCode, HttpStatus, NotFoundException, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiBody, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { Response } from 'express';
import { AuthenticatedUser } from '../../common/guards/jwt-auth.guard';
import { ComplianceService } from './compliance.service';

@ApiTags('compliance')
@Controller('compliance')
@ApiBearerAuth()
export class ComplianceController {
  constructor(private readonly complianceService: ComplianceService) {}

  /**
   * Generate and download GDPR data export.
   * Returns a JSON file with all user data across the platform.
   */
  @Get('data-export')
  @ApiOperation({ summary: 'Generate GDPR data export for current user' })
  @ApiQuery({ name: 'format', required: false, enum: ['json', 'download'], description: 'Response format' })
  @ApiResponse({ status: 200, description: 'Data export generated successfully' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async exportData(
    @Req() req: { user: AuthenticatedUser },
    @Res() res: Response,
    @Query('format') format?: 'json' | 'download',
  ) {
    const userId = req.user.id;
    const data = await this.complianceService.exportUserData(userId);

    if (format === 'download') {
      const filepath = await this.complianceService.saveExportToFile(userId, data);
      return res.download(filepath, `data-export-${userId}-${Date.now()}.json`);
    }

    return res.json(data);
  }

  /**
   * Request account deletion (GDPR Right to Erasure).
   * Requires confirmation token to prevent accidental deletion.
   */
  @Post('account-deletion/request')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request account deletion confirmation token' })
  @ApiResponse({ status: 200, description: 'Confirmation token generated' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async requestAccountDeletion(@Req() req: { user: AuthenticatedUser }) {
    const userId = req.user.id;
    const user = await this.complianceService['prisma'].user.findUnique({ where: { id: userId } });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const confirmationToken = this.complianceService.generateDeletionToken(userId, user.email);

    return {
      message: 'Account deletion requested. Use the confirmation token to confirm deletion.',
      confirmationToken,
      warning: 'This action is irreversible. All your data will be permanently deleted or anonymized.',
    };
  }

  /**
   * Confirm and execute account deletion.
   * Requires the confirmation token from the request endpoint.
   */
  @Delete('account-deletion')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Confirm and execute account deletion (GDPR Article 17)' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        confirmationToken: { type: 'string', example: 'abc123...' },
      },
      required: ['confirmationToken'],
    },
  })
  @ApiResponse({ status: 200, description: 'Account deleted successfully' })
  @ApiResponse({ status: 400, description: 'Invalid confirmation token' })
  @ApiResponse({ status: 404, description: 'User not found' })
  async deleteAccount(
    @Req() req: { user: AuthenticatedUser },
    @Body('confirmationToken') confirmationToken: string,
  ) {
    const userId = req.user.id;
    const result = await this.complianceService.deleteUserAccount(userId, confirmationToken);
    return result;
  }
}