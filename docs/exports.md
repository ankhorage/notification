# Public API

## createNotificationClient

Kind: `function`
Module: `src/features/notifications/application/createNotificationClient.ts`
Source: `src/features/notifications/application/createNotificationClient.ts:41:1`

Creates a notification client that delegates permission state to the canonical
permissions owner and platform work to an isolated adapter.

### Signatures

- `(options: CreateNotificationClientOptions) => NotificationClient`
  - options: `CreateNotificationClientOptions`
  - returns: `NotificationClient`

## CreateNotificationClientOptions

Kind: `type`
Module: `src/features/notifications/application/createNotificationClient.ts`
Source: `src/features/notifications/application/createNotificationClient.ts:32:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| permissionClient | property | `PermissionClient` | yes |  |
| platform | property | `NotificationPlatformAdapter` | yes |  |

## NotificationClient

Kind: `type`
Module: `src/features/notifications/application/createNotificationClient.ts`
Source: `src/features/notifications/application/createNotificationClient.ts:14:1`

The permission-aware client API available to application code.

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| cancelAsync | method | `(id: string) => Promise<void>` | yes |  |
| dismissAsync | method | `(id: string) => Promise<void>` | yes |  |
| getInitialEventAsync | method | `() => Promise<NotificationEvent \| undefined>` | yes |  |
| getPermissionAsync | method | `() => Promise<PermissionState>` | yes |  |
| openSettingsAsync | method | `() => Promise<void>` | yes |  |
| registerAsync | method | `() => Promise<NotificationRegistration>` | yes |  |
| requestPermissionAsync | method | `() => Promise<PermissionState>` | yes |  |
| scheduleAsync | method | `(message: NotificationMessage, delayMs: number) => Promise<string>` | yes |  |
| subscribe | method | `(listener: (event: NotificationEvent) => void) => () => void` | yes |  |
| subscribeRegistrationRefresh | method | `(listener: (registration: NotificationRegistration) => void, onError: (error: unknown) => void) => () => void` | yes |  |
| supports | method | `(operation: NotificationOperation) => boolean` | yes |  |
| unregisterAsync | method | `() => Promise<void>` | yes |  |

## NotificationEvent

Kind: `type`
Module: `src/types/notification.ts`
Source: `src/types/notification.ts:32:1`

A normalized, serializable notification lifecycle event.

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| actionId | property | `string \| undefined` | no |  |
| kind | property | `NotificationEventKind` | yes |  |
| message | property | `NotificationMessage` | yes |  |
| platform | property | `NotificationPlatform` | yes |  |

## NotificationEventKind

Kind: `unknown`
Module: `src/types/notification.ts`
Source: `src/types/notification.ts:29:1`

## NotificationMessage

Kind: `type`
Module: `src/types/notification.ts`
Source: `src/types/notification.ts:22:1`

Serializable content for local display and server-authorized delivery.

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| body | property | `string` | yes |  |
| data | property | `SerializableValue \| undefined` | no |  |
| id | property | `string \| undefined` | no |  |
| title | property | `string` | yes |  |

## NotificationOperation

Kind: `unknown`
Module: `src/types/notification.ts`
Source: `src/types/notification.ts:39:1`

## NotificationPlatform

Kind: `unknown`
Module: `src/types/notification.ts`
Source: `src/types/notification.ts:3:1`

## NotificationPlatformAdapter

Kind: `type`
Module: `src/features/notifications/ports/notificationPlatform.ts`
Source: `src/features/notifications/ports/notificationPlatform.ts:9:1`

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| cancelAsync | method | `(id: string) => Promise<void>` | yes |  |
| dismissAsync | method | `(id: string) => Promise<void>` | yes |  |
| getInitialEventAsync | method | `() => Promise<NotificationEvent \| undefined>` | yes |  |
| platform | property | `NotificationPlatform` | yes |  |
| registerAsync | method | `() => Promise<NotificationRegistration>` | yes |  |
| scheduleAsync | method | `(message: NotificationMessage, delayMs: number) => Promise<string>` | yes |  |
| subscribe | method | `(listener: (event: NotificationEvent) => void) => () => void` | yes |  |
| subscribeRegistrationRefresh | method | `(listener: (registration: NotificationRegistration) => void, onError: (error: unknown) => void) => () => void` | yes |  |
| supports | method | `(operation: NotificationOperation) => boolean` | yes |  |
| unregisterAsync | method | `() => Promise<void>` | yes |  |

## NotificationRegistration

Kind: `type`
Module: `src/types/notification.ts`
Source: `src/types/notification.ts:16:1`

A provider-specific identity registered for one client platform.

### Members

| Name | Kind | Type | Required | Description |
| --- | --- | --- | --- | --- |
| identity | property | `NotificationRegistrationIdentity` | yes |  |
| platform | property | `NotificationPlatform` | yes |  |

## NotificationRegistrationIdentity

Kind: `unknown`
Module: `src/types/notification.ts`
Source: `src/types/notification.ts:5:1`

## NotificationUnsupportedError

Kind: `type`
Module: `src/types/notification.ts`
Source: `src/types/notification.ts:42:1`

Explicitly reports an operation that a selected platform cannot perform.
