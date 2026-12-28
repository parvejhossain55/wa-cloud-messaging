import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateDeviceDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  name?: string;
}

export class UpdateDeviceDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  name: string;
}

export class DisconnectDeviceDto {
  @IsOptional()
  @IsBoolean()
  logout?: boolean;
}

export class UpdateAwayModeDto {
  @IsBoolean()
  awayEnabled: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  awayMessage?: string;

  @IsOptional()
  @IsString()
  awayStartAt?: string | null;

  @IsOptional()
  @IsString()
  awayEndAt?: string | null;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10080)
  awayCooldownMin?: number;
}

export class UpdateCallReplyDto {
  @IsBoolean()
  callReplyEnabled: boolean;

  @IsOptional()
  @IsBoolean()
  callAutoReject?: boolean;

  @IsOptional()
  @IsBoolean()
  callReplyOnMissed?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  callReplyMessage?: string;

  @IsOptional()
  @IsString()
  callReplyStartAt?: string | null;

  @IsOptional()
  @IsString()
  callReplyEndAt?: string | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10080)
  callReplyCooldownMin?: number;
}

export class UpdateAiVoiceDto {
  @IsBoolean()
  aiCallEnabled: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  aiCallVoice?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  aiCallGreeting?: string;

  @IsOptional()
  @IsString()
  @MaxLength(6000)
  aiCallPrompt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  aiCallModel?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(30)
  aiCallAnswerDelaySec?: number;
}
