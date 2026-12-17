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

interface ExpoDevicePushTokenLike {
  readonly data: unknown;
  readonly type: string;
}

interface ExpoNotificationsLike {
  readonly DEFAULT_ACTION_IDENTIFIER: string;
  addNotificationReceivedListener(
    listener: (notification: ExpoNotificationLike) => void,
  ): ExpoSubscriptionLike;
  addNotificationResponseReceivedListener(
    listener: (response: ExpoNotificationResponseLike) => void,
  ): ExpoSubscriptionLike;
  addPushTokenListener(listener: (token: ExpoDevicePushTokenLike) => void): ExpoSubscriptionLike;
  cancelScheduledNotificationAsync(identifier: string): Promise<void>;
  dismissNotificationAsync(identifier: string): Promise<void>;
  getDevicePushTokenAsync(): Promise<ExpoDevicePushTokenLike>;
  getLastNotificationResponse(): ExpoNotificationResponseLike | null;
  scheduleNotificationAsync(request: {
    readonly content: ExpoNotificationContentLike;
    readonly trigger: null | { readonly seconds: number };
  }): Promise<string>;
  unregisterForNotificationsAsync(): Promise<void>;
}

/*** Explicit Expo Notifications module injection keeps the neutral package root native-free. */
export interface ExpoNotificationClientOptions extends Omit<
  CreateNotificationClientOptions,
  'platform'
> {
  readonly notifications: ExpoNotificationsLike;
  readonly platform: 'android' | 'ios';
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
    subscribeRegistrationRefresh: (listener, onError) =>
      subscribeRegistrationRefresh(options, listener, onError),
    supports: () => true,
    // Android deletes the FCM token; iOS ends the APNs remote-notification registration.
    unregisterAsync: () => options.notifications.unregisterForNotificationsAsync(),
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

/*** Maps the published Expo device token (typed by host OS) to its provider identity. */
function registrationIdentity(
  options: ExpoNotificationClientOptions,
  token: ExpoDevicePushTokenLike,
): NotificationRegistrationIdentity {
  if (typeof token.data !== 'string' || token.data === '' || token.type !== options.platform) {
    throw new Error(
      `Unsupported native notification registration: ${options.platform}/${token.type}`,
    );
  }

  // Expo issues an FCM token on Android and an APNs token on iOS.
  return options.platform === 'android'
    ? { kind: 'android-fcm', token: token.data }
    : { kind: 'ios-apns', token: token.data };
}

/*** Surfaces provider token rotation as normalized registrations; failures go to the error sink. */
function subscribeRegistrationRefresh(
  options: ExpoNotificationClientOptions,
  listener: (registration: NotificationRegistration) => void,
  onError: (error: unknown) => void,
): () => void {
  const subscription = options.notifications.addPushTokenListener((token) => {
    try {
      listener({ identity: registrationIdentity(options, token), platform: options.platform });
    } catch (error: unknown) {
      onError(error);
    }
  });

  return () => {
    subscription.remove();
  };
}

/*** Reads a cold-start response as a normalized opening event. */
function getInitialEventAsync(
  options: ExpoNotificationClientOptions,
): Promise<NotificationEvent | undefined> {
  const response = options.notifications.getLastNotificationResponse();
  return Promise.resolve(response === null ? undefined : eventFromResponse(options, response));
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
    listener(eventFromResponse(options, event));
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
  options: ExpoNotificationClientOptions,
  response: ExpoNotificationResponseLike,
): NotificationEvent {
  // Expo reports a plain tap with its own published constant, never a literal 'default'.
  const isDefaultAction =
    response.actionIdentifier === options.notifications.DEFAULT_ACTION_IDENTIFIER;
  return {
    actionId: isDefaultAction ? undefined : response.actionIdentifier,
    kind: isDefaultAction ? 'opened' : 'action',
    message: messageFromContent(response.notification.request.content),
    platform: options.platform,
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
