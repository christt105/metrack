import type { communityEn } from './communityEn';

export const communityEs: typeof communityEn = {
  people: 'Personas',
  follow: 'Seguir',
  unfollow: 'Dejar de seguir',
  followsYou: 'Te sigue',
  notifyLabel: (name) => `Avisarme de la actividad de ${name}`,
  publicPage: 'Abrir página pública',
  privateActivity: 'Tus amigos no ven tu actividad mientras tu página pública esté apagada.',
  feedEmpty: 'No hay actividad de las personas que sigues en este periodo.',
  profileEmpty: 'No hay actividad en este periodo.',
  peopleEmpty: 'Todavía no hay otras personas con página pública.',
  truncatedDay: 'Parte de la actividad de este día se omite porque supera el límite de la página.',
  older: 'Cargar actividad anterior',
  today: 'Hoy',
  yesterday: 'Ayer',
  watchingNow: 'Viendo ahora',
  friends: 'Amigos',
  progress: {
    watching: (episode) => `va por el ${episode}`,
    started: (season) => `ha empezado la temporada ${season}`,
    rewatching: (episode) => `la está viendo otra vez, va por el ${episode}`,
    startedAgain: (season) => `ha vuelto a empezar la temporada ${season}`,
    caughtUp: 'está al día',
    finished: 'la ha visto entera',
    paused: (episode) => `la tiene en pausa${episode ? ` en el ${episode}` : ''}`,
    dropped: (episode) => `la dejó${episode ? ` en el ${episode}` : ''}`,
  },
  titleStatus: (kind, status) =>
    ({
      movie: {
        planned: 'la tiene pendiente',
        in_progress: 'la está viendo',
        paused: 'la tiene en pausa',
        dropped: 'la dejó',
        completed: 'la vio',
      },
      videogame: {
        planned: 'lo tiene pendiente',
        in_progress: 'lo está jugando',
        paused: 'lo tiene en pausa',
        dropped: 'lo dejó',
        completed: 'lo terminó',
      },
      book: {
        planned: 'lo tiene pendiente',
        in_progress: 'lo está leyendo',
        paused: 'lo tiene en pausa',
        dropped: 'lo dejó',
        completed: 'lo leyó',
      },
    })[kind][status],
  entry: {
    review: 'Reseña',
    related: { seasons: 'Temporadas', series: 'Serie', dlcs: 'DLC', baseGame: 'Juego base' },
    finishedOn: (day) => `Terminado el ${day}`,
    againOn: (days) => `Otra vez el ${days}`,
    reactions: 'Reacciones',
    comments: 'Comentarios',
    noComments: 'Todavía no hay comentarios.',
    write: 'Escribe un comentario',
    note: (name) => `Tu comentario se verá con tu nombre en la página pública de ${name}.`,
    markdown: 'Admite Markdown.',
    send: 'Comentar',
    edited: 'editado',
    editLabel: 'Edita tu comentario',
    deleteConfirm: '¿Eliminar este comentario?',
  },
  reactionLabels: {
    heart: 'Me encanta',
    laugh: 'Me hace gracia',
    fire: 'Brutal',
    wow: 'Me sorprende',
    sad: 'Me entristece',
    clap: 'Bravo',
  },
  commentLimit: 'Has escrito demasiados comentarios en la última hora. Prueba más tarde.',
  range: (first, last) => `${first} a ${last}`,
  episodes: (count, season) =>
    `${count} ${count === 1 ? 'episodio' : 'episodios'} de la T${season}`,
  watched: (episodes, title) => `vio ${episodes}${title ? ` de ${title}` : ''}`,
  finished: (kind, title, season) => {
    if (season !== null) return `terminó la temporada ${season}${title ? ` de ${title}` : ''}`;
    const verb = kind === 'movie' ? 'vio' : kind === 'book' ? 'leyó' : 'terminó';
    return `${verb} ${title}`;
  },
  reviewed: (kind, title, season) => {
    if (season !== null) return `reseñó la temporada ${season}${title ? ` de ${title}` : ''}`;
    if (title) return `reseñó ${title}`;
    return kind === 'movie' || kind === 'series' ? 'la reseñó' : 'lo reseñó';
  },
};
