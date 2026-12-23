import { Controller, Get, Post, Body, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PlansService } from './plans.service';
import { SubscribePlanDto } from './dto/plans.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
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
}
