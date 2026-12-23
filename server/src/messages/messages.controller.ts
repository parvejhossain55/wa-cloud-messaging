import {
  Controller,
  Get,
  Post,
  Param,
  Body,
  Query,
  Res,
  Req,
  ParseIntPipe,
  UseGuards,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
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
    @Req() req: Request,
    @Res() res: Response,
  ) {
    const { buffer, contentType, filename } = await this.messagesService.getMedia(
      user.id,
      id,
    );
    const safeName = filename.replace(/["\r\n]/g, '_');
    const total = buffer.length;

    res.setHeader('Content-Type', contentType);
    res.setHeader(
      'Content-Disposition',
      `${download === '1' ? 'attachment' : 'inline'}; filename="${safeName}"`,
    );
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'private, max-age=3600');

    const range = req.headers.range;
    if (range && download !== '1' && total > 0) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (match) {
        const start = match[1] ? parseInt(match[1], 10) : 0;
        const end = match[2] ? Math.min(parseInt(match[2], 10), total - 1) : total - 1;
        if (start >= 0 && start <= end && start < total) {
          res.status(206);
          res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
          res.setHeader('Content-Length', String(end - start + 1));
          res.send(buffer.subarray(start, end + 1));
          return;
        }
      }
    }

    res.setHeader('Content-Length', String(total));
    res.send(buffer);
  }

  @Post(':id/retry')
  retry(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.messagesService.retry(user.id, id);
  }
}
