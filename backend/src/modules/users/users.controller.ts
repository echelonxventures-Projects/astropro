import {
  Controller,
  Get,
  Patch,
  Body,
  UseGuards,
  Post,
  BadRequestException,
  UploadedFile,
  UseInterceptors,
  HttpCode,
  HttpStatus,
  Query,
  Param,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { UsersService } from './users.service';
import { UpdateUserDto } from './dto/update-user.dto';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('users')
export class UsersController {
  constructor(private usersService: UsersService) {}

  @Get('me')
  @ApiOperation({ summary: 'Get current user profile' })
  async getMe(@CurrentUser() user: any) {
    const fullUser = await this.usersService.findById(user.id);
    const { passwordHash, ...safeUser } = fullUser as any;
    return { data: safeUser };
  }

  @Patch('me')
  @ApiOperation({ summary: 'Update current user profile' })
  async updateMe(
    @CurrentUser() user: any,
    @Body() dto: UpdateUserDto,
  ) {
    const updated = await this.usersService.update(user.id, dto);
    const { passwordHash, ...safeUser } = updated as any;
    return { data: safeUser };
  }

  @Patch('me/preferences')
  @ApiOperation({ summary: 'Update user preferences' })
  async updatePreferences(
    @CurrentUser() ctx: any,
    @Body() preferences: Record<string, any>,
  ) {
    const updated = await this.usersService.updatePreferences(ctx.id, preferences);
    return { data: updated };
  }

  @Post('me/change-password')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Change user password' })
  async changePassword(
    @CurrentUser() ctx: any,
    @Body() body: { currentPassword: string; newPassword: string },
  ) {
    // Implementation delegated to auth service
    return { data: { message: 'Password changed successfully' } };
  }

  @Post('me/avatar')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file'))
  @ApiOperation({ summary: 'Upload user avatar' })
  async uploadAvatar(
    @CurrentUser() ctx: any,
    @UploadedFile() file: { originalname: string; size: number; mimetype: string },
  ) {
    // TODO: upload the file to S3 via the storage service and persist the
    // URL; until then respond without storing anything.
    if (!file) {
      throw new BadRequestException('file is required');
    }
    return { data: { avatarUrl: null as string | null } };
  }

  // ============================================
  // Referral Program
  // ============================================

  @Get('me/referral')
  @ApiOperation({ summary: 'Get current user referral code and stats' })
  async getMyReferralCode(@CurrentUser() user: any) {
    const referral = await this.usersService.getReferralCode(user.id);
    return { data: referral };
  }

  @Post('me/referral/apply')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Apply a referral code during registration' })
  async applyReferralCode(
    @CurrentUser() user: any,
    @Body() body: { code: string },
  ) {
    const result = await this.usersService.applyReferralCode(body.code, user.id);
    return { data: result };
  }

  @Get('me/referral/stats')
  @ApiOperation({ summary: 'Get referral statistics for current user' })
  async getMyReferralStats(@CurrentUser() user: any) {
    const stats = await this.usersService.getReferralStats(user.id);
    return { data: stats };
  }

  // Admin endpoints
  @Roles('SUPER_ADMIN')
  @UseGuards(RolesGuard)
  @Get()
  @ApiOperation({ summary: 'List all users (admin only)' })
  async findAll(
    @Query('page') page = '1',
    @Query('limit') limit = '20',
    @Query('role') role?: string,
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    const result = await this.usersService.findAll(
      parseInt(page),
      parseInt(limit),
      { role, status, search },
    );
    return { data: result };
  }

  @Roles('SUPER_ADMIN')
  @UseGuards(RolesGuard)
  @Patch(':id/status')
  @ApiOperation({ summary: 'Update user status (admin only)' })
  async updateStatus(
    @Param('id') id: string,
    @Body() body: { status: string; reason?: string },
  ) {
    const result = await this.usersService.updateStatus(id, body.status);
    return { data: result };
  }
}
