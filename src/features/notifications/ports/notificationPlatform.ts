import type {
  NotificationEvent,
  NotificationMessage,
  NotificationOperation,
  NotificationPlatform,
  NotificationRegistration,
} from '../../../types/notification.js';

export interface NotificationPlatformAdapter {
  readonly platform: NotificationPlatform;
  cancelAsync(id: string): Promise<void>;
  dismissAsync(id: string): Promise<void>;
  getInitialEventAsync(): Promise<NotificationEvent | undefined>;
  registerAsync(): Promise<NotificationRegistration>;
  scheduleAsync(message: NotificationMessage, delayMs: number): Promise<string>;
  subscribe(listener: (event: NotificationEvent) => void): () => void;
  subscribeRegistrationRefresh(
    listener: (registration: NotificationRegistration) => void,
    onError: (error: unknown) => void,
  ): () => void;
  supports(operation: NotificationOperation): boolean;
  unregisterAsync(): Promise<void>;
}
