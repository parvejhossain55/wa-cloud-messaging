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
  UpdateAiVoiceDto,
  UpdateAwayModeDto,
  UpdateCallReplyDto,
  UpdateDeviceDto,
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

  @Get('ai-voice/knowledge')
  getAiVoiceKnowledge() {
    return this.devicesService.getAiVoiceKnowledge();
  }

  @Post('ai-voice/knowledge/sync')
  syncAiVoiceKnowledge() {
    return this.devicesService.syncAiVoiceKnowledge();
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

  @Put(':id/away')
  async updateAwayMode(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateAwayModeDto,
  ) {
    const device = await this.devicesService.updateAwayMode(user.id, id, dto);
    return { device };
  }

  @Put(':id/call-reply')
  async updateCallReply(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateCallReplyDto,
  ) {
    const device = await this.devicesService.updateCallReply(user.id, id, dto);
    return { device };
  }

  @Put(':id/ai-voice')
  async updateAiVoice(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() dto: UpdateAiVoiceDto,
  ) {
    const device = await this.devicesService.updateAiVoice(user.id, id, dto);
    return { device };
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.devicesService.remove(user.id, id);
  }
}
