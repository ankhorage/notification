import type { NotificationMessage, NotificationRegistration } from '../../../types/notification.js';

/*** Server-side boundary for an authorized provider transport. */
export interface NotificationTransport {
  sendAsync(input: NotificationTransportRequest): Promise<NotificationTransportResult>;
}

/*** A provider-neutral server request with an explicit recipient registration. */
export interface NotificationTransportRequest {
  readonly message: NotificationMessage;
  readonly registration: NotificationRegistration;
}

/*** The serializable result of a server transport attempt. */
export interface NotificationTransportResult {
  readonly deliveryId: string;
}

/*** The server-only sending operation supplied by a host-authorized transport. */
export interface NotificationSender {
  sendAsync(input: NotificationTransportRequest): Promise<NotificationTransportResult>;
}

/*** Creates a sender without selecting or configuring a push provider. */
export function createNotificationSender(transport: NotificationTransport): NotificationSender {
  return { sendAsync: (input) => transport.sendAsync(input) };
}
