import {
  ConflictException,
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { UpdateUserDto } from './dto/update-user.dto';

@Injectable()
export class UsersService {
  constructor(private prisma: PrismaService) {}

  async findById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        preferences: true,
        consultant: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return this.mapUserResponse(user);
  }

  async findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email },
    });
  }

  async update(id: string, dto: UpdateUserDto) {
    await this.findById(id);

    if (dto.firstName !== undefined && dto.firstName.trim().length < 2) {
      throw new BadRequestException('First name must be at least 2 characters');
    }

    if (dto.lastName !== undefined && dto.lastName.trim().length < 2) {
      throw new BadRequestException('Last name must be at least 2 characters');
    }

    await this.prisma.user.update({
      where: { id },
      data: {
        firstName: dto.firstName,
        lastName: dto.lastName,
        phone: dto.phone,
        timezone: dto.timezone,
        locale: dto.locale,
      },
    });

    return this.findById(id);
  }

  async updatePreferences(userId: string, preferences: Record<string, any>) {
    return this.prisma.userPreferences.upsert({
      where: { userId },
      update: preferences,
      create: {
        userId,
        ...preferences,
      },
    });
  }

  async findAll(page = 1, limit = 20, filters: Record<string, any> = {}) {
    const skip = (page - 1) * limit;
    const where: Record<string, any> = { deletedAt: null };

    if (filters.role) where.role = filters.role;
    if (filters.status) where.status = filters.status;
    if (filters.search) {
      where.OR = [
        { firstName: { contains: filters.search, mode: 'insensitive' } },
        { lastName: { contains: filters.search, mode: 'insensitive' } },
        { email: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          phone: true,
          avatarUrl: true,
          role: true,
          status: true,
          timezone: true,
          locale: true,
          currency: true,
          createdAt: true,
          lastLoginAt: true,
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async updateStatus(id: string, status: string) {
    await this.findById(id);
    return this.prisma.user.update({
      where: { id },
      data: { status: status as any },
    });
  }

  private mapUserResponse(user: any) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      role: user.role,
      status: user.status,
      timezone: user.timezone,
      locale: user.locale,
      currency: user.currency,
      preferences: user.preferences || null,
      consultant: user.consultant
        ? {
            id: user.consultant.id,
            domain: user.consultant.domain,
            verificationStatus: user.consultant.verificationStatus,
            isAvailable: user.consultant.isAvailable,
            ratingAvg: Number(user.consultant.ratingAvg),
            ratingCount: user.consultant.ratingCount,
            totalConsultations: user.consultant.totalConsultations,
            consultationFee: Number(user.consultant.consultationFee),
            currency: user.consultant.currency,
          }
        : null,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    };
  }
}