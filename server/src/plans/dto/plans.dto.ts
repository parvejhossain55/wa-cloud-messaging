import { IsBoolean, IsOptional, IsString } from 'class-validator';

export class SubscribePlanDto {
  @IsString()
  planSlug: string;
}

export class AdminUpdateUserDto {
  @IsOptional()
  @IsString()
  planSlug?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
