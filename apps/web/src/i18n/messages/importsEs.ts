import type { importsEn } from './importsEn';

const count = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

export const importsEs: typeof importsEn = {
  title: 'Importar un historial',
  hint: 'Trae lo que viste en otro servicio, con sus fechas.',
  notConfigured:
    'Este servidor no tiene clave de la API de TMDB, así que la importación está desactivada.',
  sourceUnavailable:
    'Un servicio que la importación necesita no responde. Vuelve a intentarlo en unos minutos.',
  cornPop: {
    link: 'Importar desde CornPop',
    title: 'Importar desde CornPop',
    hint: 'Elige el archivo JSON que exporta CornPop para ver qué añadiría. El archivo no sale de este dispositivo y no se escribe nada hasta que importes.',
    choose: 'Archivo exportado',
    tooLarge: (megabytes) =>
      `El archivo pasa de ${megabytes} MB, demasiado grande para un historial.`,
    formatErrors: {
      not_json: 'Este archivo no es JSON. Elige el archivo tal como lo exportó CornPop.',
      not_cornpop: 'Esto no es una exportación de CornPop.',
      unsupported_version:
        'Esta exportación tiene una versión de formato que metrack no conoce. Lee la versión 1.',
      invalid: 'El archivo tiene datos que metrack no entiende',
    },
    credit: 'Datos de series de',
    license: 'con licencia CC BY-SA.',
  },
  checking: (done, total) => `Buscando tus títulos, ${done} de ${total}`,
  checkingHint: 'Las series largas tardan un poco. Deja esta página abierta.',
  summary: (rows, added) =>
    rows === 0
      ? 'No hay nada nuevo que importar.'
      : `${count(rows, 'título', 'títulos')} por importar, con ${count(added, 'visionado', 'visionados')}.`,
  upToDate: (n) => `${count(n, 'título ya está', 'títulos ya están')} en tu biblioteca.`,
  unwatched: (n) => `${count(n, 'título no tiene', 'títulos no tienen')} nada visto.`,
  favorites: (n) =>
    `${count(n, 'favorito no se importa', 'favoritos no se importan')}: metrack no tiene favoritos.`,
  selectAll: 'Seleccionar todo',
  selectNone: 'No seleccionar nada',
  movie: 'Película',
  episodes: (n) => count(n, 'episodio', 'episodios'),
  known: (n) => `${n} ya en tu biblioteca`,
  seasons: 'Temporadas',
  season: (number) => `Temporada ${number}`,
  dates: (from, to) => (from === to ? from : `${from} a ${to}`),
  noDates: 'Sin fecha',
  importSelected: (n) => `Importar ${count(n, 'seleccionado', 'seleccionados')}`,
  importing: (done, total) => `Importando, ${done} de ${total}`,
  importingHint: 'Deja esta página abierta hasta que termine.',
  unmatched: (n) =>
    count(n, 'título que no se puede importar', 'títulos que no se pueden importar'),
  unmatchedReasons: {
    not_found: 'no está en TMDB',
    unavailable: 'no se ha podido leer ahora, vuelve a intentarlo más tarde',
  },
  unplaced: (n) => count(n, 'episodio que se queda fuera', 'episodios que se quedan fuera'),
  unplacedHint:
    'Cada servicio numera algunas temporadas a su manera. Estos episodios no tienen un sitio seguro en TMDB, así que no se importan. Puedes marcarlos a mano.',
  unplacedReasons: {
    special: 'Especiales, que metrack no registra',
    no_match: 'Ningún episodio de TMDB es con seguridad el mismo',
    unread: 'La lista de episodios de TMDB no se ha podido leer entera',
    unverified: 'La numeración no se ha podido comprobar',
  },
  done: (titles, added) =>
    `Hecho: ${count(added, 'visionado añadido', 'visionados añadidos')} en ${count(titles, 'título', 'títulos')}.`,
  skipped: (n) => `${count(n, 'título ya estaba', 'títulos ya estaban')} al día.`,
  rejected: (n) =>
    `${count(n, 'episodio rechazado', 'episodios rechazados')} porque TMDB ya no los tiene ahí.`,
  failed: (n) =>
    `${count(n, 'título no se ha podido escribir entero', 'títulos no se han podido escribir enteros')}. Importa el archivo otra vez para añadir el resto:`,
};
