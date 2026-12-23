import {
  Controller,
  Get,
  Post,
  Put,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { DevicesService } from './devices.service';
import {
  CreateDeviceDto,
  DisconnectDeviceDto,
  UpdateDeviceDto,
  UpdateWebhookDto,
} from './dto/devices.dto';

@ApiTags('Devices')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('devices')
export class DevicesController {
  constructor(private readonly devicesService: DevicesService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const devices = await this.devicesService.list(user.id);
    return { devices };
  }

  @Post()
  async create(@CurrentUser() user: AuthUser, @Body() dto: CreateDeviceDto) {
    const device = await this.devicesService.create(user.id, dto);
    return { device };
  }

  @Patch(':id')
  async rename(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateDeviceDto,
  ) {
    const device = await this.devicesService.rename(user.id, id, dto);
    return { device };
  }

  @Post(':id/connect')
  connect(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.devicesService.connect(user.id, id);
  }

  @Post(':id/disconnect')
  disconnect(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: DisconnectDeviceDto,
  ) {
    return this.devicesService.disconnect(user.id, id, Boolean(dto?.logout));
  }

  @Get(':id/qr')
  getQr(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.devicesService.getQr(user.id, id);
  }

  @Post(':id/rotate-key')
  rotateKey(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.devicesService.rotateKey(user.id, id);
  }

  @Put(':id/webhook')
  async updateWebhook(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateWebhookDto,
  ) {
    const device = await this.devicesService.updateWebhook(user.id, id, dto);
    return { device };
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.devicesService.remove(user.id, id);
  }
}
