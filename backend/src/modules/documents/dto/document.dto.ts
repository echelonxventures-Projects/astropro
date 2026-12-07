import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { AccessLevel } from '@prisma/client';

export class ShareDocumentDto {
  @ApiProperty({ description: 'Email or user id of the recipient' })
  @IsString()
  sharedWith: string;

  @ApiPropertyOptional({ enum: AccessLevel, default: AccessLevel.VIEW })
  @IsOptional()
  @IsEnum(AccessLevel)
  accessLevel?: AccessLevel;

  @ApiPropertyOptional({ description: 'ISO date; share expires after this time' })
  @IsOptional()
  @IsString()
  expiresAt?: string;
}

export class ListDocumentsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  limit?: number = 20;
}