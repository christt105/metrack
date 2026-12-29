/** Why a file cannot be read as a CornPop export. `path` says where, for a file with the wrong shape. */
export class CornPopFormatError extends Error {
  constructor(
    readonly code: 'too_large' | 'not_json' | 'not_cornpop' | 'unsupported_version' | 'invalid',
    readonly path: string = '',
  ) {
    super(path === '' ? code : `${code}: ${path}`);
    this.name = 'CornPopFormatError';
  }
}
