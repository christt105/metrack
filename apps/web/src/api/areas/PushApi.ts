import type {
  PushDevice,
  PushStatus,
  PushSubscribeRequest,
  PushTestRequest,
  PushTestResult,
} from '@metrack/domain';
import type { HttpTransport } from '../HttpTransport';

export class PushApi {
  constructor(private readonly transport: HttpTransport) {}

  status(): Promise<PushStatus> {
    return this.transport.request('GET', '/push');
  }

  devices(): Promise<PushDevice[]> {
    return this.transport.request('GET', '/push/devices');
  }

  subscribe(subscription: PushSubscribeRequest): Promise<PushDevice> {
    return this.transport.request('POST', '/push/subscriptions', subscription);
  }

  unsubscribe(endpoint: string): Promise<void> {
    return this.transport.request('POST', '/push/unsubscribe', { endpoint });
  }

  removeDevice(id: number): Promise<void> {
    return this.transport.request('DELETE', `/push/devices/${id}`);
  }

  test(text: PushTestRequest): Promise<PushTestResult> {
    return this.transport.request('POST', '/push/test', text);
  }
}
