import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { SubscriptionStatus, UserRole } from '@prisma/client';

export class AdminCreateUserDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name: string;

  @IsEmail()
  email: string;

  @IsString()
  @MinLength(6)
  @MaxLength(100)
  password: string;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsString()
  planSlug?: string;
}

export class AdminUpdateUserDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name?: string;

  @IsOptional()
  @IsString()
  planSlug?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @IsOptional()
  @IsEnum(UserRole)
  role?: UserRole;

  @IsOptional()
  @IsEnum(SubscriptionStatus)
  subscriptionStatus?: SubscriptionStatus;

  @IsOptional()
  @IsInt()
  @Min(1)
  extendDays?: number;
}

export class AdminResetPasswordDto {
  @IsString()
  @MinLength(6)
  @MaxLength(100)
  password: string;
}

export class AdminCreatePlanDto {
  @IsString()
  @MinLength(2)
  @MaxLength(40)
  @Matches(/^[a-z0-9_-]+$/, {
    message: 'Plan slug must contain only lowercase letters, numbers, hyphens, or underscores',
  })
  slug: string;

  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name: string;

  @IsString()
  @MaxLength(280)
  description: string;

  @IsInt()
  @Min(0)
  priceMonthlyCents: number;

  @IsInt()
  @Min(-1)
  maxDevices: number;

  @IsInt()
  @Min(-1)
  maxMessagesPerMonth: number;

  @IsInt()
  @Min(-1)
  maxCampaignsPerMonth: number;

  @IsInt()
  @Min(-1)
  maxAutoReplies: number;

  @IsOptional()
  @IsBoolean()
  webhooksEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  apiEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AdminUpdatePlanDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(60)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(280)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  priceMonthlyCents?: number;

  @IsOptional()
  @IsInt()
  @Min(-1)
  maxDevices?: number;

  @IsOptional()
  @IsInt()
  @Min(-1)
  maxMessagesPerMonth?: number;

  @IsOptional()
  @IsInt()
  @Min(-1)
  maxCampaignsPerMonth?: number;

  @IsOptional()
  @IsInt()
  @Min(-1)
  maxAutoReplies?: number;

  @IsOptional()
  @IsBoolean()
  webhooksEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  apiEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class AdminForceDisconnectDto {
  @IsOptional()
  @IsBoolean()
  logout?: boolean;
}

export class AdminCleanQueueDto {
  @IsIn(['completed', 'failed'])
  status: 'completed' | 'failed';
}

export class UpdatePlatformSettingsDto {
  @IsOptional()
  @IsBoolean()
  allowSignups?: boolean;

  @IsOptional()
  @IsString()
  defaultPlanSlug?: string;

  @IsOptional()
  @IsBoolean()
  announcementEnabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  announcementText?: string;

  @IsOptional()
  @IsIn(['info', 'warning', 'success', 'danger'])
  announcementTone?: 'info' | 'warning' | 'success' | 'danger';
}
