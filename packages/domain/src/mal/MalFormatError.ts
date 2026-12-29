/** Why a file cannot be read as a MyAnimeList export. `path` says where, for a file with the wrong shape. */
export class MalFormatError extends Error {
  constructor(
    readonly code: 'too_large' | 'unreadable' | 'unsafe' | 'not_mal' | 'manga' | 'invalid',
    readonly path: string = '',
  ) {
    super(path === '' ? code : `${code}: ${path}`);
    this.name = 'MalFormatError';
  }
}
