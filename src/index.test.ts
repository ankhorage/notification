import { expect, test } from 'bun:test';

import { Permission } from '@ankhorage/permissions';

import { CAPABILITIES } from './capabilities/index.js';
import { createExpoNotificationClient } from './expo/index.js';
import { createNotificationSender } from './server/index.js';
import { createWebNotificationClient } from './web/index.js';

import * as entrypoint from './index.js';

const deniedPermissionClient = {
  getStatus: () =>
    Promise.resolve({
      granted: false,
      permission: Permission.Notifications,
      status: 'denied' as const,
    }),
  request: () =>
    Promise.resolve({
      granted: false,
      permission: Permission.Notifications,
      status: 'denied' as const,
    }),
};

const grantedPermissionClient = {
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

test('loads the package entrypoint', () => {
  expect(entrypoint).toBeDefined();
});

test('requires the existing notification permission before registration', () => {
  const client = entrypoint.createNotificationClient({
    permissionClient: deniedPermissionClient,
    platform: {
      cancelAsync: () => Promise.resolve(),
      dismissAsync: () => Promise.resolve(),
      getInitialEventAsync: () => Promise.resolve(undefined),
      platform: 'web',
      registerAsync: () => Promise.resolve(webRegistration),
      scheduleAsync: () => Promise.resolve('scheduled'),
      subscribe: () => () => undefined,
      subscribeRegistrationRefresh: () => () => undefined,
      supports: () => false,
      unregisterAsync: () => Promise.resolve(),
    },
  });

  expect(client.registerAsync()).rejects.toThrow('Notification permission must be granted');
});

test('publishes bindable notification actions and emitted lifecycle events', () => {
  expect(CAPABILITIES.map(({ access, id }) => ({ access, id }))).toEqual([
    { access: ['invoke'], id: 'notification.send' },
    { access: ['invoke'], id: 'notification.register' },
    { access: ['invoke'], id: 'notification.unregister' },
    { access: ['invoke'], id: 'notification.schedule' },
    { access: ['invoke'], id: 'notification.cancel' },
    { access: ['invoke'], id: 'notification.dismiss' },
    { access: ['emit'], id: 'notification.received' },
    { access: ['emit'], id: 'notification.opened' },
    { access: ['emit'], id: 'notification.action' },
  ]);
});

test('keeps provider transport behind the server sender boundary', () => {
  const sender = createNotificationSender({
    sendAsync: () => Promise.resolve({ deliveryId: 'delivery-1' }),
  });

  expect(
    sender.sendAsync({
      message: { body: 'Body', title: 'Title' },
      registration: { identity: { kind: 'android-fcm', token: 'token' }, platform: 'android' },
    }),
  ).resolves.toEqual({ deliveryId: 'delivery-1' });
});

test('normalizes Expo action responses and preserves the native registration identity', async () => {
  const events: unknown[] = [];
  const client = createExpoNotificationClient({
    notifications: createExpoNotifications(),
    permissionClient: grantedPermissionClient,
    platform: 'android',
  });

  client.subscribe((event) => events.push(event));
  expect(await client.registerAsync()).toEqual({
    identity: { kind: 'android-fcm', token: 'device-token' },
    platform: 'android',
  });
  expect(events).toEqual([
    {
      actionId: 'reply',
      kind: 'action',
      message: { body: 'Body', data: { route: '/inbox' }, title: 'Title' },
      platform: 'android',
    },
  ]);
});

test('uses Web Push subscriptions and reports unsupported browser scheduling explicitly', async () => {
  const client = createWebNotificationClient({
    applicationServerKey: new Uint8Array([1]),
    permissionClient: grantedPermissionClient,
    serviceWorker: { pushManager: createPushManager() },
  });

  expect(await client.registerAsync()).toEqual({
    identity: webRegistration.identity,
    platform: 'web',
  });
  expect(client.scheduleAsync({ body: 'Body', title: 'Title' }, 1)).rejects.toThrow(
    'unsupported: schedule',
  );
});

function createExpoNotifications() {
  return {
    DEFAULT_ACTION_IDENTIFIER: 'expo.modules.notifications.actions.DEFAULT',
    addPushTokenListener: () => ({ remove: () => undefined }),
    unregisterForNotificationsAsync: () => Promise.resolve(),
    addNotificationReceivedListener: () => ({ remove: () => undefined }),
    addNotificationResponseReceivedListener: (
      listener: (event: {
        readonly actionIdentifier: string;
        readonly notification: {
          readonly request: {
            readonly content: {
              readonly body?: null | string;
              readonly data?: unknown;
              readonly title?: null | string;
            };
          };
        };
      }) => void,
    ) => {
      listener({
        actionIdentifier: 'reply',
        notification: {
          request: { content: { body: 'Body', data: { route: '/inbox' }, title: 'Title' } },
        },
      });
      return { remove: () => undefined };
    },
    cancelScheduledNotificationAsync: () => Promise.resolve(),
    dismissNotificationAsync: () => Promise.resolve(),
    getDevicePushTokenAsync: () => Promise.resolve({ data: 'device-token', type: 'android' }),
    getLastNotificationResponse: () => null,
    scheduleNotificationAsync: () => Promise.resolve('scheduled'),
  };
}

function createPushManager() {
  return {
    getSubscription: () => Promise.resolve(null),
    subscribe: () =>
      Promise.resolve({
        endpoint: 'https://example.test',
        toJSON: () => ({ endpoint: 'https://example.test', keys: { auth: 'auth', p256dh: 'key' } }),
        unsubscribe: () => Promise.resolve(true),
      }),
  };
}
