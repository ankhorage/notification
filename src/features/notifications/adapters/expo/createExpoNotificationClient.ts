import { isSerializableValue } from '@ankhorage/contracts';

import type {
  NotificationEvent,
  NotificationMessage,
  NotificationRegistration,
  NotificationRegistrationIdentity,
} from '../../../../types/notification.js';
import type {
  CreateNotificationClientOptions,
  NotificationClient,
} from '../../application/createNotificationClient.js';
import { createNotificationClient } from '../../application/createNotificationClient.js';
import type { NotificationPlatformAdapter } from '../../ports/notificationPlatform.js';

interface ExpoSubscriptionLike {
  remove(): void;
}

interface ExpoNotificationLike {
  readonly request: { readonly content: ExpoNotificationContentLike };
}

interface ExpoNotificationContentLike {
  readonly body?: null | string;
  readonly data?: unknown;
  readonly title?: null | string;
}

interface ExpoNotificationResponseLike {
  readonly actionIdentifier: string;
  readonly notification: ExpoNotificationLike;
}

interface ExpoNotificationsLike {
  addNotificationReceivedListener(
    listener: (notification: ExpoNotificationLike) => void,
  ): ExpoSubscriptionLike;
  addNotificationResponseReceivedListener(
    listener: (response: ExpoNotificationResponseLike) => void,
  ): ExpoSubscriptionLike;
  cancelScheduledNotificationAsync(identifier: string): Promise<void>;
  dismissNotificationAsync(identifier: string): Promise<void>;
  getDevicePushTokenAsync(): Promise<{ readonly data: string; readonly type: 'apns' | 'fcm' }>;
  getLastNotificationResponseAsync(): Promise<ExpoNotificationResponseLike | null>;
  scheduleNotificationAsync(request: {
    readonly content: ExpoNotificationContentLike;
    readonly trigger: null | { readonly seconds: number };
  }): Promise<string>;
}

/*** Explicit Expo Notifications module injection keeps the neutral package root native-free. */
export interface ExpoNotificationClientOptions extends Omit<
  CreateNotificationClientOptions,
  'platform'
> {
  readonly notifications: ExpoNotificationsLike;
  readonly platform: 'android' | 'ios';
  readonly iosRegistrationKind?: 'ios-apns' | 'ios-fcm';
}

/*** Creates an Expo Notifications adapter with no Expo import in the neutral entrypoint. */
export function createExpoNotificationClient(
  options: ExpoNotificationClientOptions,
): NotificationClient {
  return createNotificationClient({
    permissionClient: options.permissionClient,
    platform: createExpoPlatformAdapter(options),
  });
}

/*** Builds the native edge adapter around the injected Expo Notifications module. */
function createExpoPlatformAdapter(
  options: ExpoNotificationClientOptions,
): NotificationPlatformAdapter {
  return {
    cancelAsync: (id) => options.notifications.cancelScheduledNotificationAsync(id),
    dismissAsync: (id) => options.notifications.dismissNotificationAsync(id),
    getInitialEventAsync: () => getInitialEventAsync(options),
    platform: options.platform,
    registerAsync: () => registerAsync(options),
    scheduleAsync: (message, delayMs) => scheduleAsync(options.notifications, message, delayMs),
    subscribe: (listener) => subscribe(options, listener),
    supports: () => true,
    unregisterAsync: () => Promise.resolve(),
  };
}

/*** Converts a native registration token into its actual platform/provider identity. */
async function registerAsync(
  options: ExpoNotificationClientOptions,
): Promise<NotificationRegistration> {
  const token = await options.notifications.getDevicePushTokenAsync();

  return {
    identity: registrationIdentity(options, token),
    platform: options.platform,
  };
}

/*** Preserves the provider distinction required for native token handling. */
function registrationIdentity(
  options: ExpoNotificationClientOptions,
  token: { readonly data: string; readonly type: 'apns' | 'fcm' },
): NotificationRegistrationIdentity {
  if (options.platform === 'android' && token.type === 'fcm') {
    return { kind: 'android-fcm', token: token.data };
  }

  if (options.platform === 'ios' && token.type === 'apns') {
    return { kind: 'ios-apns', token: token.data };
  }

  if (
    options.platform === 'ios' &&
    token.type === 'fcm' &&
    options.iosRegistrationKind === 'ios-fcm'
  ) {
    return { kind: 'ios-fcm', token: token.data };
  }

  throw new Error(
    `Unsupported native notification registration: ${options.platform}/${token.type}`,
  );
}

/*** Reads a cold-start response as a normalized opening event. */
async function getInitialEventAsync(
  options: ExpoNotificationClientOptions,
): Promise<NotificationEvent | undefined> {
  const response = await options.notifications.getLastNotificationResponseAsync();
  return response === null ? undefined : eventFromResponse(options.platform, response);
}

/*** Registers reception and response observers and converts them to stable event payloads. */
function subscribe(
  options: ExpoNotificationClientOptions,
  listener: (event: NotificationEvent) => void,
): () => void {
  const received = options.notifications.addNotificationReceivedListener((notification) => {
    listener(eventFromNotification(options.platform, 'received', notification));
  });
  const response = options.notifications.addNotificationResponseReceivedListener((event) => {
    listener(eventFromResponse(options.platform, event));
  });

  return () => {
    received.remove();
    response.remove();
  };
}

/*** Schedules through the native platform; callers can inspect adapter support before invoking it. */
function scheduleAsync(
  notifications: ExpoNotificationsLike,
  message: NotificationMessage,
  delayMs: number,
): Promise<string> {
  if (delayMs < 0) {
    return Promise.reject(new Error('Notification delay must not be negative.'));
  }

  return notifications.scheduleNotificationAsync({
    content: { body: message.body, data: message.data, title: message.title },
    trigger: { seconds: delayMs / 1000 },
  });
}

/*** Normalizes a received Expo notification without exposing Expo event objects. */
function eventFromNotification(
  platform: 'android' | 'ios',
  kind: 'received',
  notification: ExpoNotificationLike,
): NotificationEvent {
  return {
    kind,
    message: messageFromContent(notification.request.content),
    platform,
  };
}

/*** Normalizes an opened notification or action response. */
function eventFromResponse(
  platform: 'android' | 'ios',
  response: ExpoNotificationResponseLike,
): NotificationEvent {
  const isDefaultAction = response.actionIdentifier === 'default';
  return {
    actionId: isDefaultAction ? undefined : response.actionIdentifier,
    kind: isDefaultAction ? 'opened' : 'action',
    message: messageFromContent(response.notification.request.content),
    platform,
  };
}

/*** Converts the supported serializable Expo notification content shape. */
function messageFromContent(content: ExpoNotificationContentLike): NotificationMessage {
  return {
    body: content.body ?? '',
    data: isSerializableValue(content.data) ? content.data : undefined,
    title: content.title ?? '',
  };
}
