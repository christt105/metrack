export const HOME_HOST = '127.0.0.1';
export const HOME_PORT = process.env.METRACK_E2E_PORT ?? '18097';
export const HOME_URL = `http://${HOME_HOST}:${HOME_PORT}`;
export const OWNER_NAME = 'Biblioteca de prueba';
export const PUBLIC_HANDLE = 'biblioteca-de-prueba';
export const PUBLIC_MOVIE = 'El mapa de la lluvia';
export const PUBLIC_REVIEW = 'Un viaje entrañable por el valle.';
export const EDIT_MOVIE = 'El jardín de cristal';
export const FOLLOWED_SERIES = 'Puerto secreto';
export const FRIEND_SERIES = 'Faro de invierno';
export const NEXT_EPISODE = 'La brújula';
export const GAME = 'Islas de tinta';
export const ORDERED_SERIES = 'Caminos del bosque';
export const ORDERED_REVIEW = 'Una temporada redonda.';
export const EPISODE_ROWS_USER = 'Filas de episodios';
export const EPISODE_ROWS_SERIES = 'Mareas del norte';

export function shareViewer(project: string, retry: number): string {
  return `Persona que comparte ${project} ${retry + 1}`;
}

export function writeUser(project: string, retry: number): string {
  return `Prueba de edición ${project} ${retry + 1}`;
}

export function friendViewer(project: string, retry: number): string {
  return `Amistad de prueba ${project} ${retry + 1}`;
}

export function communityViewer(project: string, retry: number): string {
  return `Persona de prueba ${project} ${retry + 1}`;
}
