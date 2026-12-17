import type {
  NotificationEvent,
  NotificationRegistration,
} from '../../../../types/notification.js';
import { NotificationUnsupportedError } from '../../../../types/notification.js';
import type {
  CreateNotificationClientOptions,
  NotificationClient,
} from '../../application/createNotificationClient.js';
import { createNotificationClient } from '../../application/createNotificationClient.js';
import type { NotificationPlatformAdapter } from '../../ports/notificationPlatform.js';

interface PushSubscriptionLike {
  readonly endpoint: string;
  toJSON(): {
    readonly endpoint?: string;
    readonly keys?: { readonly auth?: string; readonly p256dh?: string };
  };
  unsubscribe(): Promise<boolean>;
}

interface PushManagerLike {
  getSubscription(): Promise<null | PushSubscriptionLike>;
  subscribe(options: {
    readonly applicationServerKey: BufferSource;
    readonly userVisibleOnly: true;
  }): Promise<PushSubscriptionLike>;
}

interface ServiceWorkerRegistrationLike {
  readonly pushManager: PushManagerLike;
}

/*** Browser inputs are structural so this package never imports browser globals at module load. */
export interface WebNotificationClientOptions extends Omit<
  CreateNotificationClientOptions,
  'platform'
> {
  readonly applicationServerKey: BufferSource;
  readonly serviceWorker: ServiceWorkerRegistrationLike;
  readonly eventSource?: WebNotificationEventSource;
}

/*** Composable bridge from an existing service worker to normalized notification events. */
export interface WebNotificationEventSource {
  subscribe(listener: (event: NotificationEvent) => void): () => void;
  getInitialEventAsync?(): Promise<NotificationEvent | undefined>;
  /**
   * Signals a `pushsubscriptionchange` observed by the host's service worker. Browsers expose it
   * only there, so refresh is supported solely when the host provides this bridge.
   */
  subscribeSubscriptionChange?(listener: () => void): () => void;
}

/*** Creates a browser client without replacing or owning the application's service worker. */
export function createWebNotificationClient(
  options: WebNotificationClientOptions,
): NotificationClient {
  return createNotificationClient({
    permissionClient: options.permissionClient,
    platform: createWebPlatformAdapter(options),
  });
}

/*** Builds the Web Push and browser-notification edge adapter. */
function createWebPlatformAdapter(
  options: WebNotificationClientOptions,
): NotificationPlatformAdapter {
  return {
    cancelAsync: () => Promise.reject(new NotificationUnsupportedError('cancel')),
    dismissAsync: () => Promise.reject(new NotificationUnsupportedError('dismiss')),
    getInitialEventAsync: () =>
      options.eventSource?.getInitialEventAsync?.() ?? Promise.resolve(undefined),
    platform: 'web',
    registerAsync: () => registerAsync(options),
    scheduleAsync: () => Promise.reject(new NotificationUnsupportedError('schedule')),
    subscribe: (listener) => options.eventSource?.subscribe(listener) ?? (() => undefined),
    subscribeRegistrationRefresh: (listener, onError) =>
      subscribeRegistrationRefresh(options, listener, onError),
    supports: (operation) =>
      operation === 'refresh' && options.eventSource?.subscribeSubscriptionChange !== undefined,
    unregisterAsync: () => unregisterAsync(options.serviceWorker.pushManager),
  };
}

/*** Registers the browser's actual Web Push subscription without treating it as a native token. */
async function registerAsync(
  options: WebNotificationClientOptions,
): Promise<NotificationRegistration> {
  const subscription = await options.serviceWorker.pushManager.subscribe({
    applicationServerKey: options.applicationServerKey,
    userVisibleOnly: true,
  });
  const serialized = subscription.toJSON();
  const { keys } = serialized;

  if (serialized.endpoint === undefined || keys?.auth === undefined || keys.p256dh === undefined) {
    throw new Error('Web Push registration did not provide a complete subscription identity.');
  }

  return {
    identity: {
      endpoint: serialized.endpoint,
      keys: { auth: keys.auth, p256dh: keys.p256dh },
      kind: 'web-push',
    },
    platform: 'web',
  };
}

/*** Re-subscribes when the host reports a rotated subscription and emits the new identity. */
function subscribeRegistrationRefresh(
  options: WebNotificationClientOptions,
  listener: (registration: NotificationRegistration) => void,
  onError: (error: unknown) => void,
): () => void {
  const { eventSource } = options;

  if (eventSource?.subscribeSubscriptionChange === undefined) {
    throw new NotificationUnsupportedError('refresh');
  }

  return eventSource.subscribeSubscriptionChange(() => {
    registerAsync(options).then(listener, onError);
  });
}

/*** Unsubscribes the existing Web Push subscription; no subscription means nothing to remove. */
async function unregisterAsync(pushManager: PushManagerLike): Promise<void> {
  const subscription = await pushManager.getSubscription();

  if (subscription === null) {
    return;
  }

  // The browser reports a refused removal as false; that must not look like success.
  if (!(await subscription.unsubscribe())) {
    throw new Error('Web Push subscription could not be removed.');
  }
}
