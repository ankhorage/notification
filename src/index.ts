export type {
  CreateNotificationClientOptions,
  NotificationClient,
} from './features/notifications/application/createNotificationClient.js';
export { createNotificationClient } from './features/notifications/application/createNotificationClient.js';
export type { NotificationPlatformAdapter } from './features/notifications/ports/notificationPlatform.js';
export type {
  NotificationEvent,
  NotificationEventKind,
  NotificationMessage,
  NotificationOperation,
  NotificationPlatform,
  NotificationRegistration,
  NotificationRegistrationIdentity,
} from './types/notification.js';
export { NotificationUnsupportedError } from './types/notification.js';
