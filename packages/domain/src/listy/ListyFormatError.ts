/** Why a file cannot be read as a Listy export. `path` says where. */
export class ListyFormatError extends Error {
  constructor(
    readonly code: 'too_large' | 'not_json' | 'not_listy' | 'invalid',
    readonly path: string = '',
  ) {
    super(path === '' ? code : `${code}: ${path}`);
    this.name = 'ListyFormatError';
  }
}
