import { IsBoolean, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateDeviceDto {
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

export class UpdateWebhookDto {
  @IsOptional()
  @IsString()
  webhookUrl?: string;

  @IsOptional()
  @IsString()
  webhookSecret?: string;
}
