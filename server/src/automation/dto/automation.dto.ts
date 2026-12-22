import { IsBoolean, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { AutoReplyMatchType } from '@prisma/client';

export class CreateAutoReplyDto {
  @IsOptional()
  @IsString()
  deviceId?: string | null;

  @IsString()
  @MinLength(1)
  keyword: string;

  @IsOptional()
  @IsEnum(AutoReplyMatchType)
  matchType?: AutoReplyMatchType;

  @IsString()
  @MinLength(1)
  replyText: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateAutoReplyDto {
  @IsOptional()
  @IsString()
  deviceId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(1)
  keyword?: string;

  @IsOptional()
  @IsEnum(AutoReplyMatchType)
  matchType?: AutoReplyMatchType;

  @IsOptional()
  @IsString()
  @MinLength(1)
  replyText?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
