import { expect, test } from 'bun:test';

import { Permission } from '@ankhorage/permissions';

import { createExpoNotificationClient } from '../../expo/index.js';
import { createWebNotificationClient } from '../../web/index.js';

const DEFAULT_ACTION_IDENTIFIER = 'expo.modules.notifications.actions.DEFAULT';

const permissionClient = {
  getStatus: () =>
    Promise.resolve({
      granted: true,
      permission: Permission.Notifications,
      status: 'granted' as const,
    }),
  request: () =>
    Promise.resolve({
      granted: true,
      permission: Permission.Notifications,
      status: 'granted' as const,
    }),
};

const webRegistration = {
  identity: {
    endpoint: 'https://example.test',
    keys: { auth: 'auth', p256dh: 'key' },
    kind: 'web-push' as const,
  },
  platform: 'web' as const,
};

interface ExpoToken {
  readonly data: unknown;
  readonly type: string;
}

type ExpoTokenListener = (token: ExpoToken) => void;

function createExpoNotifications(
  overrides: { readonly actionIdentifier?: string; readonly token?: ExpoToken } = {},
) {
  const tokenListeners: ExpoTokenListener[] = [];
  const unregistered: string[] = [];
  const content = { body: 'Body', data: { route: '/inbox' }, title: 'Title' };
  return {
    DEFAULT_ACTION_IDENTIFIER,
    addNotificationReceivedListener: () => ({ remove: () => undefined }),
    addNotificationResponseReceivedListener: (
      listener: (event: {
        readonly actionIdentifier: string;
        readonly notification: { readonly request: { readonly content: typeof content } };
      }) => void,
    ) => {
      const actionIdentifier = overrides.actionIdentifier ?? 'reply';
      listener({ actionIdentifier, notification: { request: { content } } });
      return { remove: () => undefined };
    },
    addPushTokenListener: (listener: ExpoTokenListener) => {
      tokenListeners.push(listener);
      return { remove: () => void tokenListeners.splice(tokenListeners.indexOf(listener), 1) };
    },
    cancelScheduledNotificationAsync: () => Promise.resolve(),
    dismissNotificationAsync: () => Promise.resolve(),
    emitToken: (token: ExpoToken) => tokenListeners.forEach((listener) => listener(token)),
    getDevicePushTokenAsync: () =>
      Promise.resolve(overrides.token ?? { data: 'device-token', type: 'android' }),
    getLastNotificationResponse: () => null,
    scheduleNotificationAsync: () => Promise.resolve('scheduled'),
    tokenListeners,
    unregisterForNotificationsAsync: () => {
      unregistered.push('unregistered');
      return Promise.resolve();
    },
    unregistered,
  };
}

function createSubscription(unsubscribe: () => Promise<boolean> = () => Promise.resolve(true)) {
  return {
    endpoint: 'https://example.test',
    toJSON: () => ({ endpoint: 'https://example.test', keys: { auth: 'auth', p256dh: 'key' } }),
    unsubscribe,
  };
}

function createPushManager(existing: null | ReturnType<typeof createSubscription> = null) {
  return {
    getSubscription: () => Promise.resolve(existing),
    subscribe: () => Promise.resolve(createSubscription()),
  };
}

test('treats only the published Expo default identifier as an opening tap', () => {
  const opened: unknown[] = [];
  createExpoNotificationClient({
    notifications: createExpoNotifications({ actionIdentifier: DEFAULT_ACTION_IDENTIFIER }),
    permissionClient,
    platform: 'ios',
  }).subscribe((event) => opened.push(event));
  const literal: unknown[] = [];
  createExpoNotificationClient({
    notifications: createExpoNotifications({ actionIdentifier: 'default' }),
    permissionClient,
    platform: 'ios',
  }).subscribe((event) => literal.push(event));

  expect(opened).toMatchObject([{ actionId: undefined, kind: 'opened' }]);
  expect(literal).toMatchObject([{ actionId: 'default', kind: 'action' }]);
});

test('maps Expo tokens by host platform and rejects mismatched or empty tokens', async () => {
  const ios = createExpoNotificationClient({
    notifications: createExpoNotifications({ token: { data: 'apns-token', type: 'ios' } }),
    permissionClient,
    platform: 'ios',
  });
  const mismatched = createExpoNotificationClient({
    notifications: createExpoNotifications({ token: { data: 'token', type: 'ios' } }),
    permissionClient,
    platform: 'android',
  });
  const empty = createExpoNotificationClient({
    notifications: createExpoNotifications({ token: { data: { endpoint: 'x' }, type: 'ios' } }),
    permissionClient,
    platform: 'ios',
  });

  expect(await ios.registerAsync()).toEqual({
    identity: { kind: 'ios-apns', token: 'apns-token' },
    platform: 'ios',
  });
  expect(mismatched.registerAsync()).rejects.toThrow('Unsupported native notification');
  expect(empty.registerAsync()).rejects.toThrow('Unsupported native notification');
});

test('native unregistration reaches Expo and propagates its failure', async () => {
  const notifications = createExpoNotifications();
  const client = createExpoNotificationClient({
    notifications,
    permissionClient,
    platform: 'android',
  });
  await client.unregisterAsync();
  expect(notifications.unregistered).toEqual(['unregistered']);

  const failing = createExpoNotificationClient({
    notifications: {
      ...notifications,
      unregisterForNotificationsAsync: () => Promise.reject(new Error('token deletion failed')),
    },
    permissionClient,
    platform: 'android',
  });
  expect(failing.unregisterAsync()).rejects.toThrow('token deletion failed');
});

test('delivers rotated Expo push tokens, reports bad tokens, and stops after unsubscribe', () => {
  const notifications = createExpoNotifications();
  const client = createExpoNotificationClient({
    notifications,
    permissionClient,
    platform: 'android',
  });
  const registrations: unknown[] = [];
  const errors: unknown[] = [];
  const stop = client.subscribeRegistrationRefresh(
    (registration) => registrations.push(registration),
    (error) => errors.push(error),
  );

  notifications.emitToken({ data: 'rotated', type: 'android' });
  notifications.emitToken({ data: 'wrong', type: 'ios' });
  stop();
  notifications.emitToken({ data: 'ignored', type: 'android' });

  expect(client.supports('refresh')).toBe(true);
  expect(registrations).toEqual([
    { identity: { kind: 'android-fcm', token: 'rotated' }, platform: 'android' },
  ]);
  expect(errors).toHaveLength(1);
  expect(notifications.tokenListeners).toHaveLength(0);
});

test('Web Push removal fails loudly when the browser refuses it and tolerates no subscription', async () => {
  const create = (existing: null | ReturnType<typeof createSubscription>) =>
    createWebNotificationClient({
      applicationServerKey: new Uint8Array([1]),
      permissionClient,
      serviceWorker: { pushManager: createPushManager(existing) },
    });

  expect(
    create(createSubscription(() => Promise.resolve(false))).unregisterAsync(),
  ).rejects.toThrow('could not be removed');
  expect(await create(createSubscription()).unregisterAsync()).toBeUndefined();
  expect(await create(null).unregisterAsync()).toBeUndefined();
});

test('Web Push refresh needs the host service-worker bridge and re-subscribes on change', async () => {
  const changes: (() => void)[] = [];
  const bridged = createWebNotificationClient({
    applicationServerKey: new Uint8Array([1]),
    eventSource: {
      subscribe: () => () => undefined,
      subscribeSubscriptionChange: (listener) => {
        changes.push(listener);
        return () => undefined;
      },
    },
    permissionClient,
    serviceWorker: { pushManager: createPushManager() },
  });
  const unbridged = createWebNotificationClient({
    applicationServerKey: new Uint8Array([1]),
    permissionClient,
    serviceWorker: { pushManager: createPushManager() },
  });

  const registrations: unknown[] = [];
  bridged.subscribeRegistrationRefresh(
    (registration) => registrations.push(registration),
    () => undefined,
  );
  changes[0]?.();
  await Promise.resolve();
  await Promise.resolve();

  expect(bridged.supports('refresh')).toBe(true);
  expect(registrations).toEqual([webRegistration]);
  expect(unbridged.supports('refresh')).toBe(false);
  expect(() =>
    unbridged.subscribeRegistrationRefresh(
      () => undefined,
      () => undefined,
    ),
  ).toThrow('unsupported: refresh');
});
