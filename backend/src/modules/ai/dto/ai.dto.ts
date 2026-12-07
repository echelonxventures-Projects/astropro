import { IsEnum, IsInt, IsNumber, IsOptional, IsString, Min } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ConsultantDomain } from '@prisma/client';

export class CreateSessionDto {
  @ApiProperty({ enum: ConsultantDomain })
  @IsEnum(ConsultantDomain)
  domain: ConsultantDomain;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  title?: string;
}

export class SendMessageDto {
  @ApiProperty()
  @IsString()
  content: string;
}

export class GenerateResponseDto {
  @ApiProperty({ description: 'User message sent to the model' })
  @IsString()
  content: string;

  @ApiProperty({ enum: ConsultantDomain })
  @IsEnum(ConsultantDomain)
  domain: ConsultantDomain;

  @ApiPropertyOptional({ description: 'Use an existing session instead of creating one' })
  @IsOptional()
  @IsString()
  sessionId?: string;
}

export class ListSessionsQueryDto {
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