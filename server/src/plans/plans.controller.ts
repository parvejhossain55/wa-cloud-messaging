import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PlansService } from './plans.service';
import { AdminUpdateUserDto, SubscribePlanDto } from './dto/plans.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Plans & Billing')
@Controller()
export class PlansController {
  constructor(private readonly plansService: PlansService) {}

  @Get('plans')
  async listPlans() {
    const plans = await this.plansService.getActivePlans();
    return { plans };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Get('billing/subscription')
  getBilling(@CurrentUser() user: AuthUser) {
    return this.plansService.getUserQuotaUsage(user.id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard)
  @Post('billing/subscribe')
  subscribe(@CurrentUser() user: AuthUser, @Body() dto: SubscribePlanDto) {
    return this.plansService.changeUserPlan(user.id, dto.planSlug);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Get('admin/users')
  async adminListUsers() {
    const users = await this.plansService.listUsersWithUsage();
    return { users };
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Patch('admin/users/:id')
  async adminUpdateUser(@Param('id') id: string, @Body() dto: AdminUpdateUserDto) {
    const user = await this.plansService.adminUpdateUser(id, dto);
    return { user };
  }
}
