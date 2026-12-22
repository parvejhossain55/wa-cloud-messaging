import {
  Controller,
  Get,
  Post,
  Put,
  Delete,
  Param,
  Body,
  Query,
  ParseIntPipe,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { AutomationService } from './automation.service';
import { CreateAutoReplyDto, UpdateAutoReplyDto } from './dto/automation.dto';

@ApiTags('Automation')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller()
export class AutomationController {
  constructor(private readonly automationService: AutomationService) {}

  @Get('auto-replies')
  async listAutoReplies(@CurrentUser() user: AuthUser) {
    const rules = await this.automationService.listAutoReplies(user.id);
    return { rules };
  }

  @Post('auto-replies')
  async createAutoReply(@CurrentUser() user: AuthUser, @Body() dto: CreateAutoReplyDto) {
    const rule = await this.automationService.createAutoReply(user.id, dto);
    return { rule };
  }

  @Put('auto-replies/:id')
  async updateAutoReply(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateAutoReplyDto,
  ) {
    const rule = await this.automationService.updateAutoReply(user.id, id, dto);
    return { rule };
  }

  @Delete('auto-replies/:id')
  deleteAutoReply(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.automationService.deleteAutoReply(user.id, id);
  }

  @Get('webhook-logs')
  async listWebhookLogs(@CurrentUser() user: AuthUser, @Query('limit') limit?: string) {
    const logs = await this.automationService.listWebhookLogs(user.id, limit);
    return { logs };
  }
}
