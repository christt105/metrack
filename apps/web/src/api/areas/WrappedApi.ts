import type { WrappedSummary, WrappedYearsResponse } from '@metrack/domain';
import type { HttpTransport } from '../HttpTransport';

export class WrappedApi {
  constructor(private readonly transport: HttpTransport) {}

  years(): Promise<WrappedYearsResponse> {
    return this.transport.request('GET', '/wrapped');
  }

  summary(year: number): Promise<WrappedSummary> {
    return this.transport.request('GET', `/wrapped/${year}`);
  }

  /** The summary of a year as the public pages tell it, without what is pending review. */
  publicSummary(year: number): Promise<WrappedSummary> {
    return this.transport.request('GET', `/wrapped/${year}/public`);
  }
}
