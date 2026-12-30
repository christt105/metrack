import type { WrappedBestCategory } from '@metrack/domain';
import type { wrappedEn } from './wrappedEn';
import { wrappedFormat } from './wrappedFormat';

const f = wrappedFormat('es-ES');

const BEST: Record<WrappedBestCategory, string> = {
  movie: 'Lo mejor en películas',
  season: 'Lo mejor en series',
  videogame: 'Lo mejor en juegos',
  book: 'Lo mejor en libros',
  mixed: 'Lo mejor del resto',
};

const onDays = (weekday: number): string => {
  const name = f.weekdayName(weekday);
  return name.endsWith('s') ? name : `${name}s`;
};

/** The Spanish (Spain) texts of the yearly summary. */
export const wrappedEs: typeof wrappedEn = {
  region: 'Tu resumen del año',
  close: 'Cerrar',
  previous: 'Tarjeta anterior',
  next: 'Tarjeta siguiente',
  progress: (index, count) => `Tarjeta ${index} de ${count}`,
  seasonTitle: (title, n) => `${title} T${n}`,
  num: (n) => f.num(n),
  progressBar: 'Progreso',
  yearSwitch: 'Año',
  loading: 'Preparando tu año...',
  empty: 'Todavía no hay resumen que enseñar.',
  notice: {
    text: (year, inProgress) =>
      inProgress ? `Tu ${year} hasta ahora` : `Tu resumen de ${year} ya está`,
    open: 'Verlo',
    dismiss: 'Descartar',
  },
  menuLink: 'Tu resumen del año',
  share: {
    button: 'Compartir tu año',
    title: (year) => `Mi ${year} en metrack`,
    copied: 'Enlace copiado.',
    shared: 'Compartido.',
    failed: 'No se pudo compartir el enlace.',
  },
  image: {
    kicker: (year) => `metrack · Wrapped ${year}`,
    title: (name, year, inProgress) => `El ${year} de ${name}${inProgress ? ' hasta ahora' : ''}`,
    hours: (minutes) => f.hours(minutes),
    days: (minutes) => (minutes >= 1440 ? `Son ${f.decimal(minutes / 1440)} días seguidos` : null),
    num: (n) => f.num(n),
    movies: (n) => f.word(n, 'película', 'películas'),
    episodes: (n) => f.word(n, 'episodio', 'episodios'),
    seasons: (n) => f.word(n, 'temporada terminada', 'temporadas terminadas'),
    games: (n) => f.word(n, 'juego terminado', 'juegos terminados'),
    books: (n) => f.word(n, 'libro', 'libros'),
    reviews: (n) => f.word(n, 'reseña', 'reseñas'),
    activeDays: (n) => f.word(n, 'día activo', 'días activos'),
    binge: 'Maratón del año',
    gameOfYear: 'Juego del año',
    genre: 'Género del año',
    month: 'Mes fuerte',
    seasonTitle: (title, n) => `${title} T${n}`,
    monthName: (month) => f.upper(f.monthName(month)),
    period: (start, end) => `Del ${f.mediumDate(start)} al ${f.mediumDate(end)}`,
    shareTitle: (year) => `Mi ${year} en metrack`,
  },
  imageShare: {
    format: 'Formato de la imagen',
    story: 'Historia',
    post: 'Publicación',
    button: 'Compartir como imagen',
    working: 'Dibujando la imagen…',
    shared: 'Compartida.',
    downloaded: 'Imagen descargada.',
    blocked: 'La imagen está lista, toca otra vez para compartirla.',
    failed: 'No se pudo crear la imagen.',
  },
  card: {
    intro: {
      kicker: 'metrack',
      title: (year, inProgress) => `Tu ${year}${inProgress ? ' hasta ahora' : ''}`,
      period: (start, end) => `Del ${f.longDate(start)} al ${f.longDate(end)}`,
      active: (n) => `${f.plural(n, 'día', 'días')} con algo que contar`,
      start: 'Toca para empezar',
    },
    time: {
      kicker: 'Tiempo',
      days: (minutes) =>
        minutes >= 1440 ? `Son ${f.decimal(minutes / 1440)} días seguidos.` : null,
      movies: 'Películas',
      episodes: 'Series',
      books: 'Libros',
      games: 'Juegos',
      lifetimeGames: 'Juegos (en total, no solo este año)',
      missing: (n) => `${f.plural(n, 'título sin', 'títulos sin')} duración todavía.`,
      hours: (minutes) => f.hours(minutes),
    },
    totals: {
      kicker: 'En números',
      movies: 'Películas',
      episodes: 'Episodios',
      seasonsFinished: 'Temporadas terminadas',
      gamesFinished: 'Juegos terminados',
      books: 'Libros',
      reviews: 'Reseñas escritas',
      rewatches: 'Vistos, jugados o leídos de nuevo',
      mostEpisodes: (title, n) =>
        `La que más episodios: ${title} (${f.plural(n, 'episodio', 'episodios')}).`,
      value: (n) => f.num(n),
    },
    month: {
      kicker: 'Tu mes',
      title: (month) => `${f.upper(f.monthName(month))} fue tu mes fuerte`,
      things: (n) => `${f.plural(n, 'cosa', 'cosas')} vistas, jugadas o leídas.`,
      record: (date, n) =>
        `Tu día récord fue el ${f.dayMonth(date)}, con ${f.plural(n, 'cosa', 'cosas')}.`,
      bar: (month, n) => `${f.upper(f.monthName(month))}: ${f.num(n)}`,
      initial: (month) => f.upper(f.monthShort(month)).slice(0, 1),
    },
    habits: {
      kicker: 'Hábitos',
      title: (weekday) => `Eres de ${f.weekdayName(weekday)}`,
      onDay: (weekday, n) => `${f.plural(n, 'cosa', 'cosas')} los ${onDays(weekday)}.`,
      streak: 'Racha más larga',
      streakDays: (n) => f.plural(n, 'día', 'días'),
      streakRange: (start, end) => `${f.dayMonth(start)} a ${f.dayMonth(end)}`,
      active: 'Días con actividad',
      activeOf: (n, days) => `${f.num(n)} de ${f.num(days)}`,
    },
    genres: {
      kicker: 'Géneros',
      caption: 'Tu género del año',
      entry: (name, n) => `${name} · ${f.plural(n, 'título', 'títulos')}`,
    },
    binge: {
      kicker: 'El maratón del año',
      pace: (episodes, days) =>
        `${f.plural(episodes, 'episodio', 'episodios')} en ${f.plural(days, 'día', 'días')}.`,
      perDay: (n) => `${f.decimal(n)} episodios al día`,
      most: (episodes) =>
        `La temporada con más episodios: ${f.plural(episodes, 'episodio', 'episodios')}.`,
    },
    keptUp: {
      kicker: 'Al día',
      title: (title) => `Seguiste ${title} casi al estreno`,
      line: (episodes, days) =>
        `${f.plural(episodes, 'episodio', 'episodios')}, vistos a los ${f.plural(Math.round(days * 10) / 10, 'día', 'días')} de media de emitirse.`,
    },
    best: {
      kicker: (category) => BEST[category],
      crown: 'Nivel corona',
      count: (n) => `${f.plural(n, 'título', 'títulos')} con esta nota`,
    },
    movies: {
      kicker: 'Películas',
      unit: (n) => f.word(n, 'película', 'películas'),
      first: 'La primera',
      last: 'La última',
      longest: 'La más larga',
      director: 'El director que más repites',
      directorCount: (name, n) => `${name} (${f.plural(n, 'película', 'películas')})`,
      rewatched: 'Las que revisionaste',
      date: (date) => f.dayMonth(date),
      duration: (minutes) => f.hours(minutes),
    },
    gameOfYear: {
      kicker: 'Juego del año',
      periodHours: (minutes) => `${f.hours(minutes)} este año.`,
      rating: 'El mejor valorado de los que jugaste.',
      finishedRating: 'El mejor valorado de los que terminaste.',
      lifetimeHours: (minutes) => `${f.hours(minutes)} en total, no solo este año.`,
    },
    gamesPlayed: {
      kicker: 'Juegos',
      unit: (n) => f.word(n, 'juego jugado', 'juegos jugados'),
      started: (n) => f.plural(n, 'juego empezado', 'juegos empezados'),
      finished: 'Terminados',
      periodHours: (minutes) => `${f.hours(minutes)} jugadas este año`,
      lifetimeHours: (minutes) => `${f.hours(minutes)} en total, no solo este año`,
      date: (date) => f.dayMonth(date),
      hours: (minutes) => f.hours(minutes),
    },
    achievements: {
      kicker: 'Logros',
      unit: (n) => `${f.word(n, 'logro desbloqueado', 'logros desbloqueados')} este año`,
      perfect: 'Juegos al 100 %',
    },
    gameTaste: {
      kicker: 'Tu forma de jugar',
      genres: 'Géneros',
      platforms: 'Plataformas',
      entry: (name, n) => `${name} · ${f.plural(n, 'juego', 'juegos')}`,
    },
    books: {
      kicker: 'Libros',
      unit: (n) => f.word(n, 'libro', 'libros'),
      pages: (n) => f.plural(n, 'página', 'páginas'),
      missingPages: (n) => `${f.plural(n, 'libro sin', 'libros sin')} número de páginas todavía.`,
      date: (date) => f.dayMonth(date),
    },
    writing: {
      kicker: 'Lo que escribiste',
      unit: (n) => f.word(n, 'reseña', 'reseñas'),
      longest: 'La más larga',
      length: (n) => f.plural(n, 'carácter', 'caracteres'),
      open: 'Leerla',
    },
    comparison: {
      kicker: (year) => `Frente a ${year}`,
      movies: 'Películas',
      seasonsFinished: 'Temporadas terminadas',
      episodes: 'Episodios',
      gamesFinished: 'Juegos terminados',
      books: 'Libros',
      hours: 'Horas',
      value: (n) => f.num(n),
      hoursValue: (minutes) => f.hours(minutes),
      up: 'Más',
      down: 'Menos',
    },
    thin: {
      kicker: 'Tu año, en pequeño',
      title: 'Un año tranquilo, pero no vacío.',
      games: (n) => f.plural(n, 'juego jugado', 'juegos jugados'),
      time: (minutes) => `${f.hours(minutes)} en total`,
      first: 'Lo primero',
      last: 'Lo último',
    },
    closing: {
      kicker: (year) => `Tu ${year} en metrack`,
      movies: (n) => f.plural(n, 'película', 'películas'),
      episodes: (n) => f.plural(n, 'episodio', 'episodios'),
      games: (n) => f.plural(n, 'juego terminado', 'juegos terminados'),
      books: (n) => f.plural(n, 'libro', 'libros'),
      hours: (minutes) => f.hours(minutes),
      undated: (n) =>
        `${f.plural(n, 'cosa sin fecha no se cuenta', 'cosas sin fecha no se cuentan')}.`,
      thanks: 'Nos vemos el año que viene.',
    },
  },
};
