import type { SerializableValue } from '@ankhorage/contracts';

export type NotificationPlatform = 'android' | 'ios' | 'web';

export type NotificationRegistrationIdentity =
  | {
      readonly endpoint: string;
      readonly keys: { readonly auth: string; readonly p256dh: string };
      readonly kind: 'web-push';
    }
  | { readonly kind: 'android-fcm'; readonly token: string }
  | { readonly kind: 'ios-apns'; readonly token: string }
  | { readonly kind: 'ios-fcm'; readonly token: string };

/*** A provider-specific identity registered for one client platform. */
export interface NotificationRegistration {
  readonly identity: NotificationRegistrationIdentity;
  readonly platform: NotificationPlatform;
}

/*** Serializable content for local display and server-authorized delivery. */
export interface NotificationMessage {
  readonly body: string;
  readonly title: string;
  readonly data?: SerializableValue;
  readonly id?: string;
}

export type NotificationEventKind = 'action' | 'opened' | 'received';

/*** A normalized, serializable notification lifecycle event. */
export interface NotificationEvent {
  readonly kind: NotificationEventKind;
  readonly message: NotificationMessage;
  readonly platform: NotificationPlatform;
  readonly actionId?: string;
}

export type NotificationOperation = 'cancel' | 'dismiss' | 'refresh' | 'schedule';

/*** Explicitly reports an operation that a selected platform cannot perform. */
export class NotificationUnsupportedError extends Error {
  public readonly operation: NotificationOperation;

  public constructor(operation: NotificationOperation) {
    super(`Notification operation is unsupported: ${operation}`);
    this.name = 'NotificationUnsupportedError';
    this.operation = operation;
  }
}
