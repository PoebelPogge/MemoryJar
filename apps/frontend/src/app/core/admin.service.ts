import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  AdminUserListItem,
  UpdateUserEmailRequest,
  UpdateUserRoleRequest,
  UpdateUserStatusRequest,
  UserRole,
} from '@memoryjar/shared-types';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);

  async getUsers(filter?: {
    search?: string;
    role?: string;
    status?: string;
  }): Promise<AdminUserListItem[]> {
    let params = new HttpParams();
    if (filter?.search) {
      params = params.set('search', filter.search.trim());
    }
    if (filter?.role && filter.role !== 'all') {
      params = params.set('role', filter.role);
    }
    if (filter?.status && filter.status !== 'all') {
      params = params.set('status', filter.status);
    }

    return firstValueFrom(
      this.http.get<AdminUserListItem[]>('/api/admin/users', { params }),
    );
  }

  async updateRole(userId: string, role: UserRole): Promise<AdminUserListItem> {
    const body: UpdateUserRoleRequest = { role };
    return firstValueFrom(
      this.http.patch<AdminUserListItem>(`/api/admin/users/${userId}/role`, body),
    );
  }

  async updateEmail(
    userId: string,
    email: string | null,
    isEmailVerified?: boolean,
  ): Promise<AdminUserListItem> {
    const body: UpdateUserEmailRequest = { email, isEmailVerified };
    return firstValueFrom(
      this.http.patch<AdminUserListItem>(`/api/admin/users/${userId}/email`, body),
    );
  }

  async updateStatus(userId: string, isActive: boolean): Promise<AdminUserListItem> {
    const body: UpdateUserStatusRequest = { isActive };
    return firstValueFrom(
      this.http.patch<AdminUserListItem>(`/api/admin/users/${userId}/status`, body),
    );
  }

  async deleteUser(userId: string): Promise<void> {
    await firstValueFrom(this.http.delete(`/api/admin/users/${userId}`));
  }
}
