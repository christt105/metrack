import * as nodeStreams from 'node:stream/web';
import { config } from '@vue/test-utils';
import { Locale } from '../src/i18n/Locale';
import { localeKey } from '../src/i18n/localeKey';
import { CdataDomParser } from './CdataDomParser';

config.global.provide = { [localeKey as symbol]: new Locale(['en']) };

if (typeof CompressionStream === 'undefined') {
  Object.assign(globalThis, { CompressionStream: nodeStreams.CompressionStream });
}
if (typeof DecompressionStream === 'undefined') {
  Object.assign(globalThis, { DecompressionStream: nodeStreams.DecompressionStream });
}
Object.assign(globalThis, { DOMParser: CdataDomParser });
