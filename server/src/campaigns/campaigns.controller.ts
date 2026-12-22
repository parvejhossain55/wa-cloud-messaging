import {
  Controller,
  Get,
  Post,
  Delete,
  Param,
  Body,
  ParseIntPipe,
  UseGuards,
  UseInterceptors,
  UploadedFiles,
} from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { createMediaMulterOptions } from '../common/utils/upload.utils';
import { CampaignsService } from './campaigns.service';

@ApiTags('Campaigns')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('campaigns')
export class CampaignsController {
  constructor(private readonly campaignsService: CampaignsService) {}

  @Get()
  async list(@CurrentUser() user: AuthUser) {
    const campaigns = await this.campaignsService.list(user.id);
    return { campaigns };
  }

  @Post()
  @UseInterceptors(
    FileFieldsInterceptor(
      [
        { name: 'media', maxCount: 1 },
        { name: 'csv', maxCount: 1 },
      ],
      createMediaMulterOptions(),
    ),
  )
  create(
    @CurrentUser() user: AuthUser,
    @Body() body: any,
    @UploadedFiles()
    files: { media?: Express.Multer.File[]; csv?: Express.Multer.File[] },
  ) {
    return this.campaignsService.create(user.id, body, files);
  }

  @Post(':id/start')
  start(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.campaignsService.start(user.id, id);
  }

  @Post(':id/pause')
  pause(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.campaignsService.pause(user.id, id);
  }

  @Post(':id/cancel')
  cancel(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.campaignsService.cancel(user.id, id);
  }

  @Get(':id/messages')
  getMessages(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.campaignsService.getMessages(user.id, id);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseIntPipe) id: number) {
    return this.campaignsService.remove(user.id, id);
  }
}
