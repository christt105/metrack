/** The English privacy page body. */
export const privacyEn = (email: string | null, tmdbLogo: string): string => {
  const contact =
    email === null
      ? '<p>For questions or requests about your data, contact the person who runs this instance of metrack.</p>'
      : `<p>For questions or requests about your data, write to <a href="mailto:${email}">${email}</a>.</p>`;
  return `<main>
<h1>Privacy</h1>
<p>metrack is a personal media tracker for movies, series, games and books. This page says what it keeps about you and what you can do with it.</p>

<h2>What is stored</h2>
<ul>
<li>Your account: a name and, if one was given when the account was created, an email address. If you sign in with Google, the identifier of your Google account is stored too. If you joined through an invitation link, the email address Google verified for your Google account is stored as well, together with the invitation you used, so the owner can tell who each account belongs to; your email address is also used to find your account when you sign in. Google sign-in creates an account only for an invitation link that is still valid.</li>
<li>What you track: titles with their status, dates, ratings, reviews, notes, tags and the edits you made to them, plus the titles you follow for release alerts and the alerts already sent.</li>
<li>Your settings: your public page handle and whether the page is on, the language, and the Jellyfin account name and similar fields the owner may have set for you. Your avatar is either an image you uploaded or a picture of a movie, series or game you chose from TheTVDB, IGDB or SteamGridDB.</li>
<li>Your notification devices, if you turn on push notifications: for each browser or device, the address and keys its push service gave metrack to reach it, a short description of the browser, and the dates it was added and last used. When you were last notified about the activity of each person you follow and about comments and reactions is stored too, so nothing is sent twice, along with whose notifications you turned off.</li>
<li>Your API tokens: name, access level and dates. Only a one-way hash of each token is stored.</li>
<li>Your sign-in sessions, kept in a cookie that only keeps you signed in. There is no advertising, analytics or tracking.</li>
<li>Images you uploaded.</li>
</ul>
<p>The information about each title (name, synopsis, cast, release dates, standard covers) comes from public providers and sits in a catalog shared by everyone; it is not personal data. If you switch your public page on, your library, ratings and public reviews are visible at <code>/u/&lt;handle&gt;/</code> to anyone with the address, and that page is off until you turn it on.</p>

<p>When your public page is on, other signed-in users of this instance can follow you without approval. They can see your name, handle and public avatar, along with activity on published titles for the last 60 days, including episodes watched, titles finished and reviews published, grouped by calendar day. They can also see how far you are in your published series, such as the last episode watched, and the status and rating of your other published titles. They can see whether you follow them. Switching your public page off hides you and your activity from the community. The people you follow and your retained activity are included in your export. Follow relationships and activity are erased when your account is deleted.</p>

<p>Signed-in users of this instance can also comment on and react to the titles your public page shows. A comment you write is stored with its date and appears with your name on the public page of the title you commented on, where anyone with the address can read it, along with your public avatar while your own public page is on. Your reactions are stored with your account, and the page only shows how many there are of each kind. You can edit or delete your comments, and the owner of the page can delete them. The comments you wrote and the reactions you left are included in your export. While your account waits for deletion they are hidden, and they are erased with it, together with those others left on your titles.</p>

<h2>Where</h2>
<p>metrack runs on Cloudflare. A Cloudflare Worker serves the website and the API, your data sits in a Cloudflare D1 database, and the images you upload sit in a Cloudflare R2 bucket.</p>
<p>The person who operates metrack also runs a small program at home, next to their own Jellyfin and Jellystat servers, to keep your tracking in step with what you played there. That part only works for accounts that have a Jellyfin account name set. It reads which titles and episodes you played and when, compares them with your tracking, and sends only the resulting changes (watched status and dates) to metrack. The same program encrypts and sends the community notifications of anyone who has them on: when you have one pending, it receives its content and the address and keys of your notification devices, uses them to send it, and neither stores them nor writes them to its logs. The operator may also keep daily copies of the database and the images at home, see below.</p>

<h2>Why</h2>
<p>Only to run the tracker for you. Nothing is sold or shared for advertising. When you search for or add a title, its name and identifiers are sent to the data providers listed below. Covers from TMDB, Steam and IGDB are loaded by your browser straight from their servers, which therefore see your IP address. So are the pictures offered when you choose an avatar, from TheTVDB, IGDB and SteamGridDB, and an avatar taken from them can be loaded from there by whoever sees it.</p>

<h2>Your data</h2>
<ul>
<li>Export: Settings has a button that downloads a ZIP with all your data as JSON and the images you own. Your data as JSON is also available from the API at <code>GET /api/account/export/data</code>, with a session or an API token.</li>
<li>Delete: Settings has a button to delete your account, confirmed by typing your handle or the word <em>delete</em>. Deleting needs the browser session; an API token cannot do it.</li>
</ul>
<p>Deleting is not immediate. Your request waits 7 days; if you sign in during that time you see a notice and can cancel. After that, your account and everything personal in it is erased, including the images only you owned. Items you added by hand to the catalog (fan games and similar) are not deleted: they stay and pass to the owner of the instance. The shared catalog entries from providers stay too.</p>

<h2>How long it is kept</h2>
<p>Your data stays while your account exists, plus the 7 days between asking for deletion and its erasure. After the erasure it can still be in two kinds of copy. Cloudflare D1 keeps a recovery history of the database for 7 days. The operator may also keep daily copies of the database at home; by default the newest 14 are kept and older ones are deleted, so what you deleted leaves them about 14 days after the erasure at most (about 21 days after your request). The number of copies kept is set by the operator.</p>

<h2>Contact</h2>
${contact}

<h2>Credits</h2>
<p><a href="https://www.themoviedb.org" rel="noopener"><img src="${tmdbLogo}" alt="TMDB" height="16"></a> This website uses TMDB and the TMDB APIs but is not endorsed, certified, or otherwise approved by TMDB.</p>
<ul>
<li>Game data comes from <a href="https://www.igdb.com/" rel="noopener">IGDB</a>, a Twitch company, using the Twitch API.</li>
<li>Book data and covers come from <a href="https://openlibrary.org/" rel="noopener">Open Library</a>, a project of the Internet Archive.</li>
<li>Game artwork comes from <a href="https://www.steamgriddb.com/" rel="noopener">SteamGridDB</a> and its contributors, and from <a href="https://store.steampowered.com/" rel="noopener">Steam</a>; Steam and its logos are trademarks of Valve Corporation.</li>
<li>Some artwork and character images of movies and series come from <a href="https://thetvdb.com/" rel="noopener">TheTVDB</a>. Metadata provided by TheTVDB; please consider adding missing information or subscribing.</li>
</ul>
</main>`;
};
