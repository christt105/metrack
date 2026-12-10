import * as nodeStreams from 'node:stream/web';
import { config } from '@vue/test-utils';
import { Locale } from '../src/i18n/Locale';
import { localeKey } from '../src/i18n/localeKey';

config.global.provide = { [localeKey as symbol]: new Locale(['en']) };

if (typeof CompressionStream === 'undefined') {
  Object.assign(globalThis, { CompressionStream: nodeStreams.CompressionStream });
}
