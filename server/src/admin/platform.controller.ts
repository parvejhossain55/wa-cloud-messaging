import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { AdminService } from './admin.service';

@ApiTags('Platform Config')
@Controller('platform')
export class PlatformController {
  constructor(private readonly adminService: AdminService) {}

  @Get('config')
  getPublicConfig() {
    return this.adminService.getPublicConfig();
  }
}
