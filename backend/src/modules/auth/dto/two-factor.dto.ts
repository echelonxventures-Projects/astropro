import { IsString, Length, Matches } from 'class-validator';

export class SetupTwoFactorResponseDto {
  secret: string;
  otpauthUrl: string;
  backupCodes: string[];
}

export class VerifyTwoFactorDto {
  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/, { message: 'twoFactorCode must be a 6-digit code' })
  code: string;
}

export class DisableTwoFactorDto {
  @IsString()
  @Length(6, 6)
  @Matches(/^\d{6}$/, { message: 'code must be a 6-digit code' })
  code: string;
}