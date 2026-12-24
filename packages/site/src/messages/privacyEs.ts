/** The Spanish privacy page body. */
export const privacyEs = (email: string | null, tmdbLogo: string): string => {
  const contact =
    email === null
      ? '<p>Para dudas o solicitudes sobre tus datos, contacta con la persona que gestiona esta instancia de metrack.</p>'
      : `<p>Para dudas o solicitudes sobre tus datos, escribe a <a href="mailto:${email}">${email}</a>.</p>`;
  return `<main>
<h1>Privacidad</h1>
<p>metrack es un registro personal de películas, series, juegos y libros. Esta página explica qué guarda sobre ti y qué puedes hacer con ello.</p>

<h2>Qué se guarda</h2>
<ul>
<li>Tu cuenta: un nombre y, si se indicó al crearla, una dirección de correo electrónico. Si inicias sesión con Google, también se guarda el identificador de tu cuenta de Google. Si te uniste mediante un enlace de invitación, se guarda además la dirección de correo que Google verificó para tu cuenta de Google, junto con la invitación que usaste, para que el propietario pueda saber a quién corresponde cada cuenta; tu correo también se usa para encontrar tu cuenta cuando inicias sesión. El inicio de sesión con Google solo crea una cuenta con un enlace de invitación que siga siendo válido.</li>
<li>Lo que registras: títulos con su estado, fechas, notas, reseñas, anotaciones, etiquetas y las ediciones que hiciste en ellos, además de los títulos que sigues para recibir avisos de estreno y los avisos ya enviados.</li>
<li>Tus ajustes: el nombre de usuario de tu página pública y si la página está activada, el idioma, y el nombre de cuenta de Jellyfin y campos similares que el propietario haya configurado para ti. Tu avatar es una imagen que has subido o una imagen de una película, serie o juego que has elegido de TheTVDB, IGDB o SteamGridDB.</li>
<li>Tus dispositivos de notificación, si activas las notificaciones push: de cada navegador o dispositivo, la dirección y las claves que su servicio de push dio a metrack para avisarlo, una breve descripción del navegador y las fechas en que se añadió y se usó por última vez. También se guarda cuándo se te avisó por última vez de la actividad de cada persona que sigues y de los comentarios y reacciones, para no repetir avisos, y de quién no quieres avisos.</li>
<li>Tus tokens de API: nombre, nivel de acceso y fechas. De cada token solo se guarda un hash irreversible.</li>
<li>Tus sesiones de inicio de sesión, guardadas en una cookie que solo sirve para mantenerte conectado. No hay publicidad, analítica ni seguimiento.</li>
<li>Las imágenes que subiste.</li>
</ul>
<p>La información de cada título (nombre, sinopsis, reparto, fechas de estreno, carátulas estándar) procede de proveedores públicos y está en un catálogo compartido por todos; no son datos personales. Si activas tu página pública, tu biblioteca, tus notas y tus reseñas públicas son visibles en <code>/u/&lt;nombre de usuario&gt;/</code> para cualquiera que tenga la dirección, y esa página permanece desactivada hasta que la actives.</p>

<p>Cuando tu página pública está activada, otras personas con sesión en esta instancia pueden seguirte sin aprobación. Ven tu nombre, tu nombre de usuario y tu avatar público, además de tu actividad de los últimos 60 días en títulos publicados: los episodios que has visto, los títulos que has terminado y las reseñas que has publicado, agrupados por día. También ven por dónde vas en tus series publicadas, como el último episodio visto, y el estado y la nota de tus otros títulos publicados. Pueden ver si tú las sigues. Al apagar tu página pública, tu perfil y tu actividad se ocultan de la comunidad. Tu exportación incluye a quién sigues y la actividad que se conserva. Al eliminar tu cuenta, se borran las relaciones de seguimiento y tu actividad.</p>

<p>Las personas con sesión en esta instancia también pueden comentar los títulos que muestra tu página pública y reaccionar a ellos. Un comentario que escribes se guarda con su fecha y aparece con tu nombre en la página pública del título que comentaste, donde puede leerlo cualquiera que tenga la dirección, junto con tu avatar público mientras tu propia página esté activada. Tus reacciones se guardan con tu cuenta y la página solo muestra cuántas hay de cada tipo. Puedes editar o borrar tus comentarios, y el dueño de la página puede borrarlos. Tu exportación incluye los comentarios que escribiste y las reacciones que pusiste. Mientras tu cuenta espera a ser eliminada quedan ocultos, y se borran con ella, junto con los que otros dejaron en tus títulos.</p>

<h2>Dónde</h2>
<p>metrack funciona en Cloudflare. Un Worker de Cloudflare sirve la web y la API, tus datos están en una base de datos Cloudflare D1 y las imágenes que subes están en un bucket de Cloudflare R2.</p>
<p>La persona que gestiona metrack también ejecuta en su casa un pequeño programa, junto a sus propios servidores de Jellyfin y Jellystat, para mantener tu registro al día con lo que reprodujiste allí. Esa parte solo funciona para cuentas que tienen un nombre de cuenta de Jellyfin configurado. Lee qué títulos y episodios reprodujiste y cuándo, lo compara con tu registro y envía a metrack únicamente los cambios resultantes (estado de visto y fechas). El mismo programa cifra y envía los avisos de la comunidad a cualquier persona que los tenga activados: cuando tienes alguno pendiente, recibe su contenido y la dirección y las claves de tus dispositivos de notificación, las usa para enviarlo y no las guarda ni las escribe en sus registros. El gestor también puede guardar en su casa copias diarias de la base de datos y de las imágenes, ver más abajo.</p>

<h2>Para qué</h2>
<p>Solo para que el registro funcione para ti. No se vende nada ni se comparte con fines publicitarios. Cuando buscas o añades un título, su nombre e identificadores se envían a los proveedores de datos indicados más abajo. Las carátulas de TMDB, Steam e IGDB las carga tu navegador directamente desde sus servidores, que por tanto ven tu dirección IP. También las imágenes que se ofrecen al elegir un avatar, de TheTVDB, IGDB y SteamGridDB, y un avatar tomado de ellos puede cargarlo desde allí quien lo vea.</p>

<h2>Tus datos</h2>
<ul>
<li>Exportar: en Ajustes hay un botón que descarga un ZIP con todos tus datos en JSON y las imágenes que te pertenecen. Tus datos en JSON también están disponibles desde la API en <code>GET /api/account/export/data</code>, con una sesión o un token de API.</li>
<li>Eliminar: en Ajustes hay un botón para eliminar tu cuenta, que se confirma escribiendo tu nombre de usuario o la palabra <em>delete</em>. Para eliminarla hace falta la sesión del navegador; un token de API no puede hacerlo.</li>
</ul>
<p>La eliminación no es inmediata. Tu solicitud espera 7 días; si inicias sesión durante ese tiempo verás un aviso y podrás cancelarla. Pasado ese plazo, tu cuenta y todo lo personal que contiene se borran, incluidas las imágenes que solo eran tuyas. Los elementos que añadiste a mano al catálogo (juegos de aficionados y similares) no se eliminan: se conservan y pasan al propietario de la instancia. Las entradas del catálogo compartido procedentes de proveedores también se conservan.</p>

<h2>Cuánto tiempo se conserva</h2>
<p>Tus datos se conservan mientras exista tu cuenta, más los 7 días entre la solicitud de eliminación y el borrado. Después del borrado aún pueden estar en dos tipos de copia. Cloudflare D1 guarda un historial de recuperación de la base de datos durante 7 días. El gestor también puede guardar en su casa copias diarias de la base de datos; por defecto se conservan las 14 más recientes y las anteriores se eliminan, de modo que lo que eliminaste desaparece de ellas como mucho unos 14 días después del borrado (unos 21 días después de tu solicitud). El número de copias que se conservan lo decide el gestor.</p>

<h2>Contacto</h2>
${contact}

<h2>Créditos</h2>
<p><a href="https://www.themoviedb.org" rel="noopener"><img src="${tmdbLogo}" alt="TMDB" height="16"></a> This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.</p>
<ul>
<li>Los datos de juegos proceden de <a href="https://www.igdb.com/" rel="noopener">IGDB</a>, una empresa de Twitch, mediante la API de Twitch.</li>
<li>Los datos y las portadas de libros proceden de <a href="https://openlibrary.org/" rel="noopener">Open Library</a>, un proyecto de Internet Archive.</li>
<li>Las ilustraciones de juegos proceden de <a href="https://www.steamgriddb.com/" rel="noopener">SteamGridDB</a> y sus colaboradores, y de <a href="https://store.steampowered.com/" rel="noopener">Steam</a>; Steam y sus logotipos son marcas comerciales de Valve Corporation.</li>
<li>Parte de las ilustraciones e imágenes de personajes de películas y series proceden de <a href="https://thetvdb.com/" rel="noopener">TheTVDB</a>. Metadatos proporcionados por TheTVDB; considera añadir la información que falte o suscribirte.</li>
</ul>
</main>`;
};
