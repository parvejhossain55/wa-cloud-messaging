import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { AdminService } from './admin.service';
import {
  AdminCleanQueueDto,
  AdminCreatePlanDto,
  AdminCreateUserDto,
  AdminForceDisconnectDto,
  AdminResetPasswordDto,
  AdminUpdatePlanDto,
  AdminUpdateUserDto,
  UpdatePlatformSettingsDto,
} from './dto/admin.dto';

@ApiTags('SaaS Admin')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  getOverview() {
    return this.adminService.getOverview();
  }

  // ---- Tenants / Users ----

  @Get('users')
  async listUsers(
    @Query('search') search?: string,
    @Query('planSlug') planSlug?: string,
    @Query('status') status?: string,
    @Query('role') role?: string,
  ) {
    const users = await this.adminService.listUsers({
      search,
      planSlug,
      status,
      role,
    });
    return { users };
  }

  @Post('users')
  async createUser(@Body() dto: AdminCreateUserDto) {
    const user = await this.adminService.createUser(dto);
    return { user };
  }

  @Get('users/:id')
  getUserDetails(@Param('id') id: string) {
    return this.adminService.getUserDetails(id);
  }

  @Patch('users/:id')
  updateUser(
    @CurrentUser() actor: AuthUser,
    @Param('id') id: string,
    @Body() dto: AdminUpdateUserDto,
  ) {
    return this.adminService.updateUser(actor.id, id, dto);
  }

  @Post('users/:id/reset-password')
  resetUserPassword(@Param('id') id: string, @Body() dto: AdminResetPasswordDto) {
    return this.adminService.resetUserPassword(id, dto.password);
  }

  @Post('users/:id/impersonate')
  impersonateUser(@Param('id') id: string) {
    return this.adminService.impersonateUser(id);
  }

  @Delete('users/:id')
  deleteUser(@CurrentUser() actor: AuthUser, @Param('id') id: string) {
    return this.adminService.deleteUser(actor.id, id);
  }

  // ---- Dynamic Plans CRUD ----

  @Get('plans')
  async listAllPlans() {
    const plans = await this.adminService.listAllPlans();
    return { plans };
  }

  @Post('plans')
  async createPlan(@Body() dto: AdminCreatePlanDto) {
    const plan = await this.adminService.createPlan(dto);
    return { plan };
  }

  @Patch('plans/:id')
  async updatePlan(@Param('id') id: string, @Body() dto: AdminUpdatePlanDto) {
    const plan = await this.adminService.updatePlan(id, dto);
    return { plan };
  }

  @Delete('plans/:id')
  deletePlan(@Param('id') id: string) {
    return this.adminService.deletePlan(id);
  }

  // ---- Global Devices Monitor ----

  @Get('devices')
  async listAllDevices(
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    const devices = await this.adminService.listAllDevices({ status, search });
    return { devices };
  }

  @Post('devices/:id/disconnect')
  forceDisconnectDevice(
    @Param('id') id: string,
    @Body() dto: AdminForceDisconnectDto,
  ) {
    return this.adminService.forceDisconnectDevice(id, Boolean(dto?.logout));
  }

  // ---- BullMQ Queues ----

  @Get('queues')
  getQueuesStatus() {
    return this.adminService.getQueuesStatus();
  }

  @Post('queues/:name/retry-failed')
  retryFailedJobs(@Param('name') name: string) {
    return this.adminService.retryFailedJobs(name);
  }

  @Post('queues/:name/clean')
  cleanQueue(@Param('name') name: string, @Body() dto: AdminCleanQueueDto) {
    return this.adminService.cleanQueue(name, dto.status);
  }

  // ---- Platform Settings ----

  @Get('settings')
  async getSettings() {
    const settings = await this.adminService.getPlatformSettings();
    return { settings };
  }

  @Patch('settings')
  async updateSettings(@Body() dto: UpdatePlatformSettingsDto) {
    const settings = await this.adminService.updatePlatformSettings(dto);
    return { settings };
  }
}
