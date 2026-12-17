import type { PermissionClient, PermissionState } from '@ankhorage/permissions';
import { Permission } from '@ankhorage/permissions';

import { NotificationUnsupportedError } from '../../../types/notification.js';
import type {
  NotificationEvent,
  NotificationMessage,
  NotificationOperation,
  NotificationRegistration,
} from '../../../types/notification.js';
import type { NotificationPlatformAdapter } from '../ports/notificationPlatform.js';

/*** The permission-aware client API available to application code. */
export interface NotificationClient {
  cancelAsync(id: string): Promise<void>;
  dismissAsync(id: string): Promise<void>;
  getInitialEventAsync(): Promise<NotificationEvent | undefined>;
  getPermissionAsync(): Promise<PermissionState>;
  openSettingsAsync(): Promise<void>;
  registerAsync(): Promise<NotificationRegistration>;
  requestPermissionAsync(): Promise<PermissionState>;
  scheduleAsync(message: NotificationMessage, delayMs: number): Promise<string>;
  subscribe(listener: (event: NotificationEvent) => void): () => void;
  subscribeRegistrationRefresh(
    listener: (registration: NotificationRegistration) => void,
    onError: (error: unknown) => void,
  ): () => void;
  supports(operation: NotificationOperation): boolean;
  unregisterAsync(): Promise<void>;
}

export interface CreateNotificationClientOptions {
  readonly permissionClient: PermissionClient;
  readonly platform: NotificationPlatformAdapter;
}

/***
 * Creates a notification client that delegates permission state to the canonical
 * permissions owner and platform work to an isolated adapter.
 */
export function createNotificationClient(
  options: CreateNotificationClientOptions,
): NotificationClient {
  return {
    cancelAsync: (id) => options.platform.cancelAsync(id),
    dismissAsync: (id) => options.platform.dismissAsync(id),
    getInitialEventAsync: () => options.platform.getInitialEventAsync(),
    getPermissionAsync: () => options.permissionClient.getStatus(Permission.Notifications),
    openSettingsAsync: () => openSettingsAsync(options.permissionClient),
    registerAsync: () => registerAsync(options),
    requestPermissionAsync: () => options.permissionClient.request(Permission.Notifications),
    scheduleAsync: (message, delayMs) => options.platform.scheduleAsync(message, delayMs),
    subscribe: (listener) => options.platform.subscribe(listener),
    subscribeRegistrationRefresh: (listener, onError) =>
      subscribeRegistrationRefresh(options.platform, listener, onError),
    supports: (operation) => options.platform.supports(operation),
    unregisterAsync: () => options.platform.unregisterAsync(),
  };
}

/*** Registers only after notification permission has been granted. */
async function registerAsync(
  options: CreateNotificationClientOptions,
): Promise<NotificationRegistration> {
  const permission = await options.permissionClient.getStatus(Permission.Notifications);

  if (!permission.granted) {
    throw new Error('Notification permission must be granted before registration.');
  }

  return options.platform.registerAsync();
}

/*** Observes provider token or subscription rotation, or reports that the host cannot deliver it. */
function subscribeRegistrationRefresh(
  platform: NotificationPlatformAdapter,
  listener: (registration: NotificationRegistration) => void,
  onError: (error: unknown) => void,
): () => void {
  if (!platform.supports('refresh')) {
    throw new NotificationUnsupportedError('refresh');
  }

  return platform.subscribeRegistrationRefresh(listener, onError);
}

/*** Opens operating-system settings when the permission adapter supports it. */
async function openSettingsAsync(permissionClient: PermissionClient): Promise<void> {
  if (permissionClient.openSettings === undefined) {
    throw new Error('Notification settings are unavailable for this platform.');
  }

  await permissionClient.openSettings();
}
