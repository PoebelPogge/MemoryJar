import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  signal,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatRippleModule } from '@angular/material/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AdminUserListItem, UserRole } from '@memoryjar/shared-types';
import { AdminService } from '../core/admin.service';
import { AuthService } from '../core/auth.service';
import { LanguageService } from '../core/language.service';

@Component({
  selector: 'mj-admin-console',
  standalone: true,
  imports: [CommonModule, FormsModule, MatSnackBarModule, MatRippleModule, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="admin-shell">
      <!-- Obere Navigationsleiste -->
      <header class="admin-header">
        <button
          type="button"
          matRipple
          class="back-btn forest-ghost-btn"
          (click)="goBack()"
          [attr.aria-label]="'admin.nav_back' | transloco"
        >
          <span class="material-symbols-rounded">arrow_back</span>
          <span>{{ 'admin.nav_back' | transloco }}</span>
        </button>

        <div class="header-titles">
          <div class="admin-badge">
            <span class="badge-icon">🛡️</span>
            <span>{{ 'admin.badge_title' | transloco }}</span>
            <span class="role-pill" [class.admin-pill]="auth.isAdmin()" [class.mod-pill]="auth.isModerator()">
              {{ auth.isAdmin() ? ('admin.role_admin' | transloco) : ('admin.role_mod' | transloco) }}
            </span>
          </div>
          <h1>{{ 'admin.title' | transloco }}</h1>
        </div>
      </header>

      <!-- Privatsphäre-Sicherheitsversprechen -->
      <section class="privacy-guarantee enchanted-glass-card">
        <div class="pg-icon">🔒</div>
        <div class="pg-content">
          <strong>{{ 'admin.privacy_title' | transloco }}</strong>
          <p>{{ 'admin.privacy_text' | transloco }}</p>
        </div>
      </section>

      <!-- Stat-Karten -->
      <section class="stats-row">
        <div class="stat-card enchanted-glass-card">
          <span class="stat-label">{{ 'admin.stat_total' | transloco }}</span>
          <span class="stat-value">{{ totalCount() }}</span>
        </div>
        <div class="stat-card enchanted-glass-card">
          <span class="stat-label">{{ 'admin.stat_active' | transloco }}</span>
          <span class="stat-value text-success">{{ activeCount() }}</span>
        </div>
        <div class="stat-card enchanted-glass-card">
          <span class="stat-label">{{ 'admin.stat_deactivated' | transloco }}</span>
          <span class="stat-value text-danger">{{ deactivatedCount() }}</span>
        </div>
        <div class="stat-card enchanted-glass-card">
          <span class="stat-label">{{ 'admin.stat_moderators' | transloco }}</span>
          <span class="stat-value text-accent">{{ moderatorCount() }}</span>
        </div>
        <div class="stat-card enchanted-glass-card">
          <span class="stat-label">{{ 'admin.stat_admins' | transloco }}</span>
          <span class="stat-value text-gold">{{ adminCount() }}</span>
        </div>
      </section>

      <!-- Filter- & Suchleiste -->
      <section class="filter-bar enchanted-glass-card">
        <div class="search-input-wrap">
          <span class="material-symbols-rounded search-icon">search</span>
          <input
            type="text"
            class="forest-input search-input"
            [placeholder]="'admin.search_placeholder' | transloco"
            [ngModel]="searchQuery()"
            (ngModelChange)="onSearchChange($event)"
          />
          @if (searchQuery()) {
            <button
              type="button"
              class="clear-btn"
              (click)="onSearchChange('')"
              [attr.aria-label]="'admin.clear_search' | transloco"
            >
              ✕
            </button>
          }
        </div>

        <div class="filter-pills-row">
          <button
            type="button"
            class="filter-chip"
            [class.active]="filterRole() === 'all' && filterStatus() === 'all'"
            (click)="setFilter('all', 'all')"
          >
            {{ 'admin.filter_all' | transloco: { count: totalCount() } }}
          </button>
          <button
            type="button"
            class="filter-chip"
            [class.active]="filterStatus() === 'active'"
            (click)="setFilter('all', 'active')"
          >
            {{ 'admin.filter_active' | transloco: { count: activeCount() } }}
          </button>
          <button
            type="button"
            class="filter-chip"
            [class.active]="filterStatus() === 'deactivated'"
            (click)="setFilter('all', 'deactivated')"
          >
            {{ 'admin.filter_deactivated' | transloco: { count: deactivatedCount() } }}
          </button>
          <button
            type="button"
            class="filter-chip"
            [class.active]="filterRole() === 'moderator'"
            (click)="setFilter('moderator', 'all')"
          >
            {{ 'admin.filter_mods' | transloco: { count: moderatorCount() } }}
          </button>
          <button
            type="button"
            class="filter-chip"
            [class.active]="filterRole() === 'admin'"
            (click)="setFilter('admin', 'all')"
          >
            {{ 'admin.filter_admins' | transloco: { count: adminCount() } }}
          </button>
        </div>
      </section>

      <!-- Nutzerliste -->
      @if (isLoading()) {
        <div class="loading-state">
          <span class="material-symbols-rounded spin">sync</span>
          <span>{{ 'admin.loading_users' | transloco }}</span>
        </div>
      } @else if (filteredUsers().length === 0) {
        <div class="empty-state enchanted-glass-card">
          <span class="empty-icon">🍃</span>
          <h3>{{ 'admin.empty_users_title' | transloco }}</h3>
          <p>{{ 'admin.empty_users_desc' | transloco }}</p>
        </div>
      } @else {
        <div class="users-list">
          @for (u of filteredUsers(); track u.id) {
            <article class="user-card enchanted-glass-card" [class.is-deactivated]="!u.isActive">
              <div class="user-meta-main">
                <span class="user-avatar">{{ u.avatarEmoji }}</span>
                <div class="user-info">
                  <div class="name-row">
                    <h2 class="user-name">{{ u.displayName }}</h2>
                    @if (u.id === auth.user()?.id) {
                      <span class="self-tag">({{ 'common.you' | transloco }})</span>
                    }

                    <!-- Rollen-Badge -->
                    @if (u.role === 'admin') {
                      <span class="badge badge-admin">{{ 'admin.badge_admin' | transloco }}</span>
                    } @else if (u.role === 'moderator') {
                      <span class="badge badge-mod">{{ 'admin.badge_mod' | transloco }}</span>
                    } @else {
                      <span class="badge badge-user">{{ 'admin.badge_user' | transloco }}</span>
                    }

                    <!-- Status-Badge -->
                    @if (u.isActive) {
                      <span class="badge badge-active">{{ 'admin.badge_active' | transloco }}</span>
                    } @else {
                      <span class="badge badge-deactivated">{{ 'admin.badge_deactivated' | transloco }}</span>
                    }
                  </div>

                  <div class="details-row">
                    @if (u.email) {
                      <span class="detail-item email-item">
                        <span class="material-symbols-rounded">mail</span>
                        <span>{{ u.email }}</span>
                        @if (u.isEmailVerified) {
                          <span class="verified-check" title="Verifiziert">✓</span>
                        }
                        @if (auth.isAdmin()) {
                          <button
                            type="button"
                            class="icon-edit-btn"
                            (click)="startEditingEmail(u)"
                            title="E-Mail bearbeiten"
                            [disabled]="isProcessing(u.id)"
                          >
                            <span class="material-symbols-rounded">edit</span>
                          </button>
                        }
                      </span>
                    } @else {
                      <span class="detail-item text-muted">
                        <span class="material-symbols-rounded">no_accounts</span>
                        <span>{{ 'admin.no_email' | transloco }}</span>
                        @if (auth.isAdmin()) {
                          <button
                            type="button"
                            class="icon-edit-btn"
                            (click)="startEditingEmail(u)"
                            title="E-Mail setzen"
                            [disabled]="isProcessing(u.id)"
                          >
                            <span class="material-symbols-rounded">add</span>
                          </button>
                        }
                      </span>
                    }

                    <span class="detail-item">
                      <span class="material-symbols-rounded">forest</span>
                      {{ u.jarsCount }} {{ u.jarsCount === 1 ? ('admin.jar_singular' | transloco) : ('admin.jar_plural' | transloco) }}
                    </span>

                    <span class="detail-item">
                      <span class="material-symbols-rounded">calendar_today</span>
                      {{ formatDate(u.createdAt) }}
                    </span>
                  </div>

                  @if (auth.isAdmin() && editingEmailUserId() === u.id) {
                    <div class="inline-email-editor">
                      <div class="email-editor-label">
                        <span class="material-symbols-rounded">mail</span>
                        <span>{{ 'admin.set_email_for' | transloco: { name: u.displayName } }}</span>
                      </div>
                      <div class="email-editor-row">
                        <input
                          type="email"
                          class="email-input"
                          [placeholder]="'admin.email_placeholder' | transloco"
                          [value]="editingEmailValue()"
                          (input)="onEditingEmailInput($event)"
                          (keydown.enter)="saveUserEmail(u)"
                          (keydown.escape)="cancelEditingEmail()"
                          [disabled]="isProcessing(u.id)"
                        />
                        <button
                          type="button"
                          class="editor-btn save-btn"
                          [disabled]="isProcessing(u.id)"
                          (click)="saveUserEmail(u)"
                          title="E-Mail speichern"
                        >
                          <span class="material-symbols-rounded">save</span>
                          <span>{{ 'common.save' | transloco }}</span>
                        </button>
                        @if (u.email) {
                          <button
                            type="button"
                            class="editor-btn clear-btn"
                            [disabled]="isProcessing(u.id)"
                            (click)="clearUserEmail(u)"
                            title="E-Mail entfernen"
                          >
                            <span class="material-symbols-rounded">delete_sweep</span>
                            <span>{{ 'admin.remove' | transloco }}</span>
                          </button>
                        }
                        <button
                          type="button"
                          class="editor-btn cancel-btn"
                          [disabled]="isProcessing(u.id)"
                          (click)="cancelEditingEmail()"
                        >
                          {{ 'common.cancel' | transloco }}
                        </button>
                      </div>
                    </div>
                  }
                </div>
              </div>

              <!-- Aktionen -->
              <div class="user-actions">
                <!-- 1. Rolle verwalten (Nur für Administratoren) -->
                @if (auth.isAdmin()) {
                  @if (u.role === 'user') {
                    <button
                      type="button"
                      class="action-btn promote-btn"
                      [disabled]="isProcessing(u.id)"
                      (click)="changeRole(u, 'moderator')"
                      title="Diesen Nutzer zum Moderator ernennen"
                    >
                      <span class="material-symbols-rounded">shield_person</span>
                      <span>{{ 'admin.btn_make_mod' | transloco }}</span>
                    </button>
                  } @else if (u.role === 'moderator') {
                    <button
                      type="button"
                      class="action-btn demote-btn"
                      [disabled]="isProcessing(u.id)"
                      (click)="changeRole(u, 'user')"
                      title="Moderator-Rolle entziehen"
                    >
                      <span class="material-symbols-rounded">person_remove</span>
                      <span>{{ 'admin.btn_revoke_mod' | transloco }}</span>
                    </button>
                  }
                }

                <!-- 2. Deaktivieren / Reaktivieren (Admin & Moderator) -->
                @if (canToggleStatus(u)) {
                  @if (u.isActive) {
                    <button
                      type="button"
                      class="action-btn deactivate-btn"
                      [disabled]="isProcessing(u.id)"
                      (click)="toggleStatus(u, false)"
                      title="Nutzer vorübergehend sperren"
                    >
                      <span class="material-symbols-rounded">block</span>
                      <span>{{ 'admin.action_deactivate' | transloco }}</span>
                    </button>
                  } @else {
                    <button
                      type="button"
                      class="action-btn reactivate-btn"
                      [disabled]="isProcessing(u.id)"
                      (click)="toggleStatus(u, true)"
                      title="Nutzerkonto wieder freigeben"
                    >
                      <span class="material-symbols-rounded">check_circle</span>
                      <span>{{ 'admin.action_activate' | transloco }}</span>
                    </button>
                  }
                }

                <!-- 3. Löschen (Admin & Moderator mit Bestätigung) -->
                @if (canDeleteUser(u)) {
                  @if (confirmDeleteId() === u.id) {
                    <div class="inline-confirm-box">
                      <span>{{ 'admin.confirm_delete_prompt' | transloco }}</span>
                      <button
                        type="button"
                        class="confirm-yes-btn"
                        [disabled]="isProcessing(u.id)"
                        (click)="executeDelete(u)"
                      >
                        {{ 'admin.confirm_delete_yes' | transloco }}
                      </button>
                      <button
                        type="button"
                        class="confirm-no-btn"
                        (click)="confirmDeleteId.set(null)"
                      >
                        {{ 'common.cancel' | transloco }}
                      </button>
                    </div>
                  } @else {
                    <button
                      type="button"
                      class="action-btn delete-btn"
                      [disabled]="isProcessing(u.id)"
                      (click)="confirmDeleteId.set(u.id)"
                      title="Nutzerkonto und Berechtigungen restlos löschen"
                    >
                      <span class="material-symbols-rounded">delete</span>
                      <span>{{ 'admin.action_delete' | transloco }}</span>
                    </button>
                  }
                }
              </div>
            </article>
          }
        </div>
      }
    </div>
  `,
  styles: [
    `
      .admin-shell {
        max-width: 960px;
        margin: 0 auto;
        padding: 24px 16px 80px;
        display: flex;
        flex-direction: column;
        gap: 20px;
        min-height: 100dvh;
        color: var(--text-primary);
      }

      .admin-header {
        display: flex;
        flex-direction: column;
        gap: 12px;

        .back-btn {
          align-self: flex-start;
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 16px;
          border-radius: 999px;
          font-size: 0.92rem;
          color: var(--firefly-gold);
          border: 1px solid var(--glass-border);
          background: var(--glass-surface);
          cursor: pointer;
          transition: background 0.2s, transform 0.15s;

          &:hover {
            background: rgba(255, 224, 130, 0.15);
            transform: translateX(-2px);
          }
        }

        .header-titles {
          display: flex;
          flex-direction: column;
          gap: 4px;

          .admin-badge {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            font-size: 0.84rem;
            color: var(--firefly-gold);
            font-weight: 600;

            .role-pill {
              font-size: 0.74rem;
              padding: 2px 8px;
              border-radius: 999px;
              font-weight: 700;
              letter-spacing: 0.02em;

              &.admin-pill {
                background: rgba(255, 224, 130, 0.2);
                color: #ffe082;
                border: 1px solid rgba(255, 224, 130, 0.4);
              }

              &.mod-pill {
                background: rgba(56, 189, 248, 0.18);
                color: #7dd3fc;
                border: 1px solid rgba(56, 189, 248, 0.35);
              }
            }
          }

          h1 {
            margin: 0;
            font-family: var(--font-serif);
            font-size: 2.2rem;
            color: var(--firefly-core);
            letter-spacing: -0.02em;
          }
        }
      }

      /* Privatsphäre-Banner */
      .privacy-guarantee {
        display: flex;
        align-items: flex-start;
        gap: 14px;
        padding: 16px 18px;
        background: rgba(16, 42, 28, 0.75);
        border: 1px solid rgba(110, 231, 183, 0.35);
        border-radius: 16px;

        .pg-icon {
          font-size: 1.6rem;
          line-height: 1;
        }

        .pg-content {
          font-size: 0.9rem;
          line-height: 1.45;
          color: var(--text-secondary);

          strong {
            color: #6ee7b7;
            display: block;
            margin-bottom: 3px;
          }

          p {
            margin: 0;
          }
        }
      }

      /* Stats */
      .stats-row {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
        gap: 12px;

        .stat-card {
          padding: 14px 16px;
          border-radius: 14px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          background: var(--glass-surface);
          border: 1px solid var(--glass-border);

          .stat-label {
            font-size: 0.76rem;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            color: var(--text-muted);
          }

          .stat-value {
            font-size: 1.6rem;
            font-weight: 700;
            font-family: var(--font-serif);

            &.text-success {
              color: #4ade80;
            }
            &.text-danger {
              color: #f87171;
            }
            &.text-accent {
              color: #38bdf8;
            }
            &.text-gold {
              color: var(--firefly-gold);
            }
          }
        }
      }

      /* Filter- & Suchleiste */
      .filter-bar {
        display: flex;
        flex-direction: column;
        gap: 12px;
        padding: 14px 16px;
        border-radius: 16px;
        background: var(--glass-surface);
        border: 1px solid var(--glass-border);

        .search-input-wrap {
          position: relative;
          display: flex;
          align-items: center;

          .search-icon {
            position: absolute;
            left: 12px;
            color: var(--text-muted);
            pointer-events: none;
            font-size: 1.3rem;
          }

          .search-input {
            width: 100%;
            padding: 10px 38px 10px 42px;
            border-radius: 12px;
            background: rgba(0, 0, 0, 0.35);
            border: 1px solid var(--glass-border);
            color: var(--text-primary);
            font-size: 0.95rem;

            &:focus {
              outline: none;
              border-color: var(--firefly-gold);
              box-shadow: 0 0 12px rgba(255, 224, 130, 0.2);
            }
          }

          .clear-btn {
            position: absolute;
            right: 12px;
            background: none;
            border: none;
            color: var(--text-muted);
            cursor: pointer;
            font-size: 0.9rem;
            padding: 4px;

            &:hover {
              color: var(--text-primary);
            }
          }
        }

        .filter-pills-row {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;

          .filter-chip {
            background: rgba(255, 255, 255, 0.05);
            border: 1px solid rgba(255, 255, 255, 0.12);
            color: var(--text-secondary);
            padding: 6px 14px;
            border-radius: 999px;
            font-size: 0.82rem;
            cursor: pointer;
            transition: all 0.2s;

            &:hover {
              background: rgba(255, 255, 255, 0.1);
            }

            &.active {
              background: rgba(255, 224, 130, 0.2);
              border-color: var(--firefly-gold);
              color: var(--firefly-core);
              font-weight: 600;
            }
          }
        }
      }

      /* Nutzerliste */
      .users-list {
        display: flex;
        flex-direction: column;
        gap: 12px;
      }

      .user-card {
        padding: 16px 18px;
        border-radius: 16px;
        background: var(--glass-surface);
        border: 1px solid var(--glass-border);
        display: flex;
        flex-direction: column;
        gap: 14px;
        transition: border-color 0.2s, background 0.2s;

        &.is-deactivated {
          opacity: 0.72;
          border-color: rgba(248, 113, 113, 0.35);
          background: rgba(30, 15, 15, 0.4);
        }

        .user-meta-main {
          display: flex;
          align-items: flex-start;
          gap: 14px;

          .user-avatar {
            font-size: 2.2rem;
            line-height: 1;
            padding: 8px;
            background: rgba(255, 255, 255, 0.06);
            border-radius: 50%;
            border: 1px solid var(--glass-border);
          }

          .user-info {
            display: flex;
            flex-direction: column;
            gap: 6px;
            flex: 1;

            .name-row {
              display: flex;
              flex-wrap: wrap;
              align-items: center;
              gap: 8px;

              .user-name {
                margin: 0;
                font-size: 1.15rem;
                font-weight: 700;
                color: var(--firefly-core);
              }

              .self-tag {
                font-size: 0.8rem;
                color: var(--firefly-gold);
                font-weight: 600;
              }

              .badge {
                font-size: 0.72rem;
                padding: 2px 8px;
                border-radius: 999px;
                font-weight: 600;

                &.badge-admin {
                  background: rgba(255, 224, 130, 0.22);
                  color: #ffe082;
                  border: 1px solid rgba(255, 224, 130, 0.45);
                }

                &.badge-mod {
                  background: rgba(56, 189, 248, 0.2);
                  color: #7dd3fc;
                  border: 1px solid rgba(56, 189, 248, 0.4);
                }

                &.badge-user {
                  background: rgba(255, 255, 255, 0.08);
                  color: var(--text-secondary);
                  border: 1px solid rgba(255, 255, 255, 0.12);
                }

                &.badge-active {
                  background: rgba(74, 222, 128, 0.18);
                  color: #86efac;
                  border: 1px solid rgba(74, 222, 128, 0.35);
                }

                &.badge-deactivated {
                  background: rgba(248, 113, 113, 0.2);
                  color: #fca5a5;
                  border: 1px solid rgba(248, 113, 113, 0.4);
                }
              }
            }

            .details-row {
              display: flex;
              flex-wrap: wrap;
              gap: 14px;
              font-size: 0.82rem;
              color: var(--text-muted);

              .detail-item {
                display: inline-flex;
                align-items: center;
                gap: 5px;

                .material-symbols-rounded {
                  font-size: 0.95rem;
                }

                .verified-check {
                  color: #4ade80;
                  font-weight: 700;
                }

                .icon-edit-btn {
                  display: inline-flex;
                  align-items: center;
                  justify-content: center;
                  background: transparent;
                  border: none;
                  color: var(--firefly-gold);
                  cursor: pointer;
                  padding: 2px 4px;
                  border-radius: 4px;
                  margin-left: 2px;
                  transition: background 0.15s, transform 0.15s;

                  .material-symbols-rounded {
                    font-size: 0.95rem;
                  }

                  &:hover:not(:disabled) {
                    background: rgba(255, 224, 130, 0.18);
                    transform: scale(1.15);
                  }

                  &:disabled {
                    opacity: 0.4;
                    cursor: not-allowed;
                  }
                }
              }
            }

            .inline-email-editor {
              margin-top: 10px;
              padding: 10px 12px;
              border-radius: 10px;
              background: rgba(15, 23, 42, 0.6);
              border: 1px solid rgba(255, 224, 130, 0.28);
              display: flex;
              flex-direction: column;
              gap: 8px;

              .email-editor-label {
                display: flex;
                align-items: center;
                gap: 6px;
                font-size: 0.8rem;
                font-weight: 600;
                color: var(--firefly-gold);

                .material-symbols-rounded {
                  font-size: 0.95rem;
                }
              }

              .email-editor-row {
                display: flex;
                flex-wrap: wrap;
                align-items: center;
                gap: 8px;

                .email-input {
                  flex: 1;
                  min-width: 200px;
                  font-size: 0.86rem;
                  padding: 7px 12px;
                  border-radius: 8px;
                  background: rgba(0, 0, 0, 0.4);
                  border: 1px solid var(--glass-border);
                  color: var(--text-primary);

                  &:focus {
                    outline: none;
                    border-color: var(--firefly-gold);
                    box-shadow: 0 0 10px rgba(255, 224, 130, 0.2);
                  }
                }

                .editor-btn {
                  display: inline-flex;
                  align-items: center;
                  gap: 4px;
                  padding: 6px 12px;
                  border-radius: 6px;
                  font-size: 0.82rem;
                  font-weight: 600;
                  cursor: pointer;
                  border: 1px solid transparent;
                  transition: all 0.15s;

                  .material-symbols-rounded {
                    font-size: 0.95rem;
                  }

                  &:disabled {
                    opacity: 0.4;
                    cursor: not-allowed;
                  }

                  &.save-btn {
                    background: #16a34a;
                    color: #fff;
                    border-color: #22c55e;

                    &:hover:not(:disabled) {
                      background: #15803d;
                    }
                  }

                  &.clear-btn {
                    background: rgba(239, 68, 68, 0.15);
                    border-color: rgba(239, 68, 68, 0.35);
                    color: #fca5a5;

                    &:hover:not(:disabled) {
                      background: rgba(239, 68, 68, 0.25);
                    }
                  }

                  &.cancel-btn {
                    background: transparent;
                    color: var(--text-secondary);
                    border: 1px solid rgba(255, 255, 255, 0.2);

                    &:hover:not(:disabled) {
                      background: rgba(255, 255, 255, 0.1);
                    }
                  }
                }
              }
            }
          }
        }

        .user-actions {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 10px;
          padding-top: 10px;
          border-top: 1px solid rgba(255, 255, 255, 0.06);

          .action-btn {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            padding: 6px 12px;
            border-radius: 8px;
            font-size: 0.84rem;
            font-weight: 600;
            cursor: pointer;
            border: 1px solid transparent;
            transition: all 0.18s;

            .material-symbols-rounded {
              font-size: 1.1rem;
            }

            &:disabled {
              opacity: 0.4;
              cursor: not-allowed;
            }

            &.promote-btn {
              background: rgba(56, 189, 248, 0.14);
              border-color: rgba(56, 189, 248, 0.35);
              color: #7dd3fc;

              &:hover:not(:disabled) {
                background: rgba(56, 189, 248, 0.25);
              }
            }

            &.demote-btn {
              background: rgba(251, 191, 36, 0.14);
              border-color: rgba(251, 191, 36, 0.35);
              color: #fde047;

              &:hover:not(:disabled) {
                background: rgba(251, 191, 36, 0.25);
              }
            }

            &.deactivate-btn {
              background: rgba(248, 113, 113, 0.14);
              border-color: rgba(248, 113, 113, 0.35);
              color: #fca5a5;

              &:hover:not(:disabled) {
                background: rgba(248, 113, 113, 0.25);
              }
            }

            &.reactivate-btn {
              background: rgba(74, 222, 128, 0.14);
              border-color: rgba(74, 222, 128, 0.35);
              color: #86efac;

              &:hover:not(:disabled) {
                background: rgba(74, 222, 128, 0.25);
              }
            }

            &.delete-btn {
              background: rgba(255, 255, 255, 0.05);
              border-color: rgba(248, 113, 113, 0.3);
              color: #fca5a5;
              margin-left: auto;

              &:hover:not(:disabled) {
                background: rgba(248, 113, 113, 0.22);
              }
            }
          }

          .inline-confirm-box {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            margin-left: auto;
            background: rgba(248, 113, 113, 0.15);
            border: 1px solid rgba(248, 113, 113, 0.4);
            padding: 4px 10px;
            border-radius: 8px;
            font-size: 0.82rem;

            .confirm-yes-btn {
              background: #dc2626;
              color: #fff;
              border: none;
              padding: 4px 8px;
              border-radius: 6px;
              cursor: pointer;
              font-weight: 700;
              font-size: 0.78rem;

              &:hover {
                background: #ef4444;
              }
            }

            .confirm-no-btn {
              background: transparent;
              color: var(--text-secondary);
              border: 1px solid rgba(255, 255, 255, 0.2);
              padding: 4px 8px;
              border-radius: 6px;
              cursor: pointer;
              font-size: 0.78rem;

              &:hover {
                background: rgba(255, 255, 255, 0.1);
              }
            }
          }
        }
      }

      .loading-state,
      .empty-state {
        padding: 48px 24px;
        text-align: center;
        border-radius: 16px;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
        color: var(--text-muted);

        .empty-icon {
          font-size: 3rem;
        }

        h3 {
          margin: 0;
          color: var(--text-primary);
        }

        .spin {
          font-size: 2.2rem;
          color: var(--firefly-gold);
          animation: spin 1.2s linear infinite;
        }
      }

      @keyframes spin {
        from {
          transform: rotate(0deg);
        }
        to {
          transform: rotate(360deg);
        }
      }

      @media (max-width: 600px) {
        .admin-shell {
          padding: 16px 12px 64px;
        }

        .user-card .user-actions .action-btn.delete-btn,
        .user-card .user-actions .inline-confirm-box {
          margin-left: 0;
          width: 100%;
          justify-content: center;
        }
      }
    `,
  ],
})
export class AdminConsolePageComponent implements OnInit {
  private readonly adminService = inject(AdminService);
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);
  private readonly langService = inject(LanguageService);

  readonly users = signal<AdminUserListItem[]>([]);
  readonly isLoading = signal(false);
  readonly searchQuery = signal('');
  readonly filterRole = signal<'all' | 'user' | 'moderator' | 'admin'>('all');
  readonly filterStatus = signal<'all' | 'active' | 'deactivated'>('all');

  readonly confirmDeleteId = signal<string | null>(null);
  readonly isProcessingId = signal<string | null>(null);
  readonly editingEmailUserId = signal<string | null>(null);
  readonly editingEmailValue = signal('');

  readonly totalCount = computed(() => this.users().length);
  readonly activeCount = computed(() => this.users().filter((u) => u.isActive).length);
  readonly deactivatedCount = computed(() => this.users().filter((u) => !u.isActive).length);
  readonly moderatorCount = computed(() => this.users().filter((u) => u.role === 'moderator').length);
  readonly adminCount = computed(() => this.users().filter((u) => u.role === 'admin').length);

  readonly filteredUsers = computed(() => {
    let list = this.users();
    const query = this.searchQuery().toLowerCase().trim();
    if (query) {
      list = list.filter(
        (u) =>
          u.displayName.toLowerCase().includes(query) ||
          (u.email && u.email.toLowerCase().includes(query)),
      );
    }
    const role = this.filterRole();
    if (role !== 'all') {
      list = list.filter((u) => u.role === role);
    }
    const status = this.filterStatus();
    if (status === 'active') {
      list = list.filter((u) => u.isActive);
    } else if (status === 'deactivated') {
      list = list.filter((u) => !u.isActive);
    }
    return list;
  });

  async ngOnInit(): Promise<void> {
    await this.loadUsers();
  }

  async loadUsers(): Promise<void> {
    this.isLoading.set(true);
    try {
      const data = await this.adminService.getUsers();
      this.users.set(data);
    } catch {
      this.snackBar.open(this.langService.translate('admin.load_error'), this.langService.translate('common.ok'), { duration: 3500 });
    } finally {
      this.isLoading.set(false);
    }
  }

  onSearchChange(val: string): void {
    this.searchQuery.set(val);
  }

  setFilter(role: 'all' | 'user' | 'moderator' | 'admin', status: 'all' | 'active' | 'deactivated'): void {
    this.filterRole.set(role);
    this.filterStatus.set(status);
  }

  isProcessing(userId: string): boolean {
    return this.isProcessingId() === userId;
  }

  canToggleStatus(target: AdminUserListItem): boolean {
    // Man kann sich nicht selbst deaktivieren
    if (target.id === this.auth.user()?.id) return false;
    // Moderatoren können weder Admins noch andere Moderatoren deaktivieren
    if (this.auth.isModerator() && (target.role === 'admin' || target.role === 'moderator')) {
      return false;
    }
    return true;
  }

  canDeleteUser(target: AdminUserListItem): boolean {
    // Man kann sich nicht selbst über dieses Interface löschen
    if (target.id === this.auth.user()?.id) return false;
    // Moderatoren können keine Admins oder Moderatoren löschen
    if (this.auth.isModerator() && (target.role === 'admin' || target.role === 'moderator')) {
      return false;
    }
    return true;
  }

  startEditingEmail(target: AdminUserListItem): void {
    if (!this.auth.isAdmin()) return;
    this.editingEmailUserId.set(target.id);
    this.editingEmailValue.set(target.email || '');
  }

  cancelEditingEmail(): void {
    this.editingEmailUserId.set(null);
    this.editingEmailValue.set('');
  }

  onEditingEmailInput(event: Event): void {
    const val = (event.target as HTMLInputElement).value;
    this.editingEmailValue.set(val);
  }

  async saveUserEmail(target: AdminUserListItem): Promise<void> {
    if (!this.auth.isAdmin()) return;
    const rawVal = this.editingEmailValue().trim().toLowerCase();
    if (rawVal) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawVal)) {
        this.snackBar.open(this.langService.translate('admin.invalid_email'), this.langService.translate('common.ok'), { duration: 3500 });
        return;
      }
    }

    this.isProcessingId.set(target.id);
    try {
      const updated = await this.adminService.updateEmail(target.id, rawVal || null);
      this.users.update((list) => list.map((u) => (u.id === target.id ? updated : u)));
      this.cancelEditingEmail();
      const actionText = rawVal
        ? this.langService.translate('admin.email_saved', { name: target.displayName })
        : this.langService.translate('admin.email_removed', { name: target.displayName });
      this.snackBar.open(actionText, this.langService.translate('common.ok'), { duration: 3000 });

      if (target.id === this.auth.user()?.id) {
        await this.auth.refreshMe();
      }
    } catch (err: unknown) {
      const msg =
        (err as { error?: { message?: string } })?.error?.message ||
        this.langService.translate('admin.save_email_error');
      this.snackBar.open(msg, this.langService.translate('common.ok'), { duration: 4000 });
    } finally {
      this.isProcessingId.set(null);
    }
  }

  async clearUserEmail(target: AdminUserListItem): Promise<void> {
    if (!this.auth.isAdmin()) return;
    this.isProcessingId.set(target.id);
    try {
      const updated = await this.adminService.updateEmail(target.id, null);
      this.users.update((list) => list.map((u) => (u.id === target.id ? updated : u)));
      this.cancelEditingEmail();
      this.snackBar.open(this.langService.translate('admin.email_removed', { name: target.displayName }), this.langService.translate('common.ok'), { duration: 3000 });

      if (target.id === this.auth.user()?.id) {
        await this.auth.refreshMe();
      }
    } catch (err: unknown) {
      const msg =
        (err as { error?: { message?: string } })?.error?.message ||
        this.langService.translate('admin.remove_email_error');
      this.snackBar.open(msg, this.langService.translate('common.ok'), { duration: 4000 });
    } finally {
      this.isProcessingId.set(null);
    }
  }

  async changeRole(target: AdminUserListItem, newRole: UserRole): Promise<void> {
    this.isProcessingId.set(target.id);
    try {
      const updated = await this.adminService.updateRole(target.id, newRole);
      this.users.update((list) => list.map((u) => (u.id === target.id ? updated : u)));
      const roleName = newRole === 'moderator' ? this.langService.translate('admin.role_mod') : this.langService.translate('admin.role_user');
      this.snackBar.open(this.langService.translate('admin.role_changed', { name: target.displayName, role: roleName }), this.langService.translate('common.ok'), { duration: 3000 });
    } catch (err: unknown) {
      const msg = (err as { error?: { message?: string } })?.error?.message || this.langService.translate('admin.role_error');
      this.snackBar.open(msg, this.langService.translate('common.ok'), { duration: 4000 });
    } finally {
      this.isProcessingId.set(null);
    }
  }

  async toggleStatus(target: AdminUserListItem, isActive: boolean): Promise<void> {
    this.isProcessingId.set(target.id);
    try {
      const updated = await this.adminService.updateStatus(target.id, isActive);
      this.users.update((list) => list.map((u) => (u.id === target.id ? updated : u)));
      const actionName = isActive ? this.langService.translate('admin.action_activate') : this.langService.translate('admin.action_deactivate');
      this.snackBar.open(this.langService.translate('admin.status_changed', { name: target.displayName, action: actionName }), this.langService.translate('common.ok'), { duration: 3000 });
    } catch (err: unknown) {
      const msg = (err as { error?: { message?: string } })?.error?.message || this.langService.translate('admin.status_error');
      this.snackBar.open(msg, this.langService.translate('common.ok'), { duration: 4000 });
    } finally {
      this.isProcessingId.set(null);
    }
  }

  async executeDelete(target: AdminUserListItem): Promise<void> {
    this.isProcessingId.set(target.id);
    try {
      await this.adminService.deleteUser(target.id);
      this.users.update((list) => list.filter((u) => u.id !== target.id));
      this.confirmDeleteId.set(null);
      this.snackBar.open(this.langService.translate('admin.user_deleted', { name: target.displayName }), this.langService.translate('common.ok'), { duration: 3000 });
    } catch (err: unknown) {
      const msg = (err as { error?: { message?: string } })?.error?.message || this.langService.translate('admin.delete_error');
      this.snackBar.open(msg, this.langService.translate('common.ok'), { duration: 4000 });
    } finally {
      this.isProcessingId.set(null);
    }
  }

  formatDate(isoStr?: string): string {
    if (!isoStr) return '';
    try {
      return new Date(isoStr).toLocaleDateString(
        this.langService.currentLang() === 'en' ? 'en-US' : 'de-DE',
        {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        },
      );
    } catch {
      return isoStr;
    }
  }

  goBack(): void {
    this.router.navigate(['/']);
  }
}
