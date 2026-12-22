import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  Res,
  ParseIntPipe,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { createMediaMulterOptions } from '../common/utils/upload.utils';
import { MessagesService } from './messages.service';

@ApiTags('Messages')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('messages')
export class MessagesController {
  constructor(private readonly messagesService: MessagesService) {}

  @Post('send')
  @UseInterceptors(FileInterceptor('media', createMediaMulterOptions()))
  send(
    @CurrentUser() user: AuthUser,
    @Body() body: any,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.messagesService.sendSingle(user.id, body, file);
  }

  @Post('check-number')
  checkNumber(@CurrentUser() user: AuthUser, @Body() body: any) {
    return this.messagesService.checkNumber(user.id, body);
  }

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() query: any) {
    return this.messagesService.list(user.id, query);
  }

  @Get('conversations')
  conversations(@CurrentUser() user: AuthUser, @Query() query: any) {
    return this.messagesService.listConversations(user.id, query);
  }

  @Get('thread')
  thread(@CurrentUser() user: AuthUser, @Query() query: any) {
    return this.messagesService.getThread(user.id, query);
  }

  @Get('export')
  async exportCsv(
    @CurrentUser() user: AuthUser,
    @Query() query: any,
    @Res() res: Response,
  ) {
    const csv = await this.messagesService.exportCsv(user.id, query);
    const stamp = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="wa-messages-${stamp}.csv"`,
    );
    res.send(csv);
  }

  @Get('stats')
  stats(@CurrentUser() user: AuthUser) {
    return this.messagesService.getStats(user.id);
  }

  @Get(':id/media')
  async media(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseIntPipe) id: number,
    @Query('download') download: string,
    @Res() res: Response,
  ) {
    const { buffer, contentType, filename } = await this.messagesService.getMedia(
      user.id,
      id,
    );
    const safeName = filename.replace(/["\r\n]/g, '_');
    res.setHeader('Content-Type', contentType);
    res.setHeader(
      'Content-Disposition',
      `${download === '1' ? 'attachment' : 'inline'}; filename="${safeName}"`,
    );
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(buffer);
  }

  @Post(':id/retry')
  retry(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.messagesService.retry(user.id, id);
  }
}
