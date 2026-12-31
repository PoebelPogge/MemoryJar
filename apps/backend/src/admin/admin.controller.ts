import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Query,
  UseGuards,
} from '@nestjs/common';
import {
  AdminUserListItem,
  UpdateUserEmailRequest,
  UpdateUserRoleRequest,
  UpdateUserStatusRequest,
} from '@memoryjar/shared-types';
import { AdminService } from './admin.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { AuthenticatedUser, CurrentUser } from '../auth/current-user.decorator';

@Controller('admin/users')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get()
  @Roles('admin', 'moderator')
  async listUsers(
    @Query('search') search?: string,
    @Query('role') role?: string,
    @Query('status') status?: string,
  ): Promise<AdminUserListItem[]> {
    return this.adminService.listUsers({ search, role, status });
  }

  @Patch(':id/role')
  @Roles('admin')
  async updateRole(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') targetUserId: string,
    @Body() body: UpdateUserRoleRequest,
  ): Promise<AdminUserListItem> {
    return this.adminService.updateRole(user.userId, targetUserId, body);
  }

  @Patch(':id/email')
  @Roles('admin')
  async updateEmail(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') targetUserId: string,
    @Body() body: UpdateUserEmailRequest,
  ): Promise<AdminUserListItem> {
    return this.adminService.updateEmail(user.userId, targetUserId, body);
  }

  @Patch(':id/status')
  @Roles('admin', 'moderator')
  async updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') targetUserId: string,
    @Body() body: UpdateUserStatusRequest,
  ): Promise<AdminUserListItem> {
    return this.adminService.updateStatus(user, targetUserId, body);
  }

  @Delete(':id')
  @Roles('admin', 'moderator')
  async deleteUser(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') targetUserId: string,
  ): Promise<{ deletedUserId: string }> {
    return this.adminService.deleteUser(user, targetUserId);
  }
}
