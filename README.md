# LifeStory

LifeStory is a private album for a family or a team. Put a voice next to an old photograph, record a story before you find the picture, or collect messages for a colleague who is leaving.

<img src="web/public/ah-ling/shop.webp" width="470" alt="Ah Ling and her dad in the watch shop. The middle clock is seven minutes fast.">

A person can appear in a photo, tell a story, or be the person the story is about. Those are separate credits. Try looking for a name and listening to a passage where that person speaks. You can also follow relatives through the tree, correct one face tag at a time and compare two accounts of a date or place.

This is a single-owner installation. The owner can create separate albums, invite organizers, contributors and viewers, and send a guest one question. Everyone who joins an album can see the whole album. Make another album for a smaller audience.

You can try the fictional family and farewell on your own computer. No cloud account or AI service is required. You identify people and correct tags yourself. LifeStory does not automatically recognize faces or transcribe recordings.

[Download the latest release](https://github.com/digital-rain-tech/lifestory/releases/latest) · [Browse the source](https://github.com/digital-rain-tech/lifestory) · [Report a problem](https://github.com/digital-rain-tech/lifestory/issues) · [Contribute](CONTRIBUTING.md)

See the [product spec](PRODUCT.md) for the family and farewell journeys, and the [roadmap](ROADMAP.md) for open work and ways to help.

**Using Ubuntu over SSH?** Follow the [private VPS trial](UBUNTU.md) to run the same app without opening a public port.

## Start on your computer

Use a regular user account on macOS or Linux. Install Node.js 22.18 or newer, pnpm 10.34.5 and PostgreSQL 17. Put `node`, `pnpm`, `initdb`, `pg_ctl`, `postgres` and `psql` on your PATH. You only need the PostgreSQL tools. LifeStory runs a separate database and never needs access to an existing cluster.

For example, with Homebrew’s PostgreSQL 17 installed, run `export PATH="$(brew --prefix postgresql@17)/bin:$PATH"`. With Ubuntu’s PostgreSQL 17 packages, the directory is typically `/usr/lib/postgresql/17/bin`. Check with `postgres --version`.

Download [lifestory-source.zip](https://github.com/digital-rain-tech/lifestory/releases/latest/download/lifestory-source.zip), extract it into a new folder and open a terminal in the directory containing `manage.mjs`. The first install needs access to the npm registry. Keep the build dependencies installed. The launcher uses `tsx`.

```sh
sh check.sh
pnpm --dir web install --frozen-lockfile --ignore-scripts
NEXT_TELEMETRY_DISABLED=1 pnpm --dir web build
node manage.mjs init --example
node manage.mjs start
```

Open [the album](http://127.0.0.1:3187/album) on that computer. In a second terminal in the same directory, run the next command and paste the five-minute code into the album. Keep this code private. It gives access to every album in this installation.

```sh
node manage.mjs code
```

Press Ctrl+C in the first terminal to stop the app and database. On subsequent visits use `node manage.mjs start` and, when needed, `node manage.mjs code`. If the default port is busy, set `LIFESTORY_PORT` to another unprivileged port for initialization. The port is saved in the settings.

**For an empty album**, omit `--example` during initialization. To keep a trial separate, choose a fresh path such as `export LIFESTORY_HOME="$HOME/.local/share/ls-trial"` before initialization. Set the same path in both terminals each time. The launcher refuses to initialize a nonempty directory. Use a short absolute path outside the source directory because local database sockets have a length limit.

## Try the examples

- In **The Lau family**, open the watch shop photo, tap a face and follow that person to another year. Look for Mei in the tree to hear her describe Mr Lau’s watch. You can find the same recording under Mr Lau as the subject. It has no photo. Relationships and face tags are editable.
- Choose **Record a story** in a family album to record up to two hours. Audio is saved in that browser every two seconds and stays private until you share a part. If the page closes, open **Record a story** again on the same device to listen, continue in a new part, save a copy or delete it. These recordings are not in the server backup, and the browser may clear them. Locking the screen or taking a call can stop recording. Recovery on real phones is [not yet verified](web/guides/phone-visit-test.md).
- Switch to **Thank you, Robin** to see a workplace farewell. Add a message or a recording. The [phone guide](web/guides/Workplace-farewell.pdf) covers invitations, roles and downloads.
- Use **Download album** as the owner or an organizer. Extract the ZIP and open `index.html` on a computer with the network off. The ZIP includes the original media, text, an open [album format](web/vendor/lifestory-album/SPEC.md) and file checksums. Keep it private. Anyone with the ZIP can read it.
- For the separate 15-scene story, visit [the public example](http://127.0.0.1:3187/preview/blue.html). Ah Ling calls the watchmaker “Dad”. The editable family album uses his name, Mr Lau.
- Run `node manage.mjs demo` while the server is running for a single-use link to the full fictional demo. Open it within 15 minutes. Demo access lasts seven days in that browser and cannot open a private album. The demo’s editing exercises are separate from your saved albums.
- The illustrations, sound effects and synthesized Cantonese voice notes are fictional. They are included so the app can run without accounts, media generators or uploads.

## Invite someone

The default address works only on this computer. To share from a second device, set up HTTPS as described below first. Send a separate invitation privately to each person. The first person who accepts within seven days joins the album. The album itself has no expiry. Each member should save their return code and keep it private. The owner can revoke access. Everyone who signs in with an owner code counts as the same person and can open the owner’s unshared recordings in that browser, so don’t share owner codes. Invite helpers as organizers, and sign out of the owner account on shared devices.

A viewer can read and listen. A contributor can add memories. In a farewell, contributors can edit and remove their own contributions. An organizer can manage the whole album, invite people and download a copy. Family members with contributor access can correct shared facts and compare competing edits. Another person’s recording is kept separate. A question link lets a guest view the prompt and one photo with its shared details and answer once without joining.

## Where the data lives

By default `$HOME/.local/share/lifestory` holds the installation. It contains `config.json` with generated secrets, `postgres/` with records, `media/` with originals and previews, and a local database log. Keep the directory private (mode 700) and the config private (600). Protect the disk and backups. Local files and the database are readable by the system account operating this installation.

The web process uses the application role. The launcher uses database administrator access for setup, migration checks, upgrades and verifying a leftover database before shutdown. PostgreSQL listens on a Unix socket inside the private directory. The app listens on loopback. Mail is off, and the storage default is the local disk. The separate `web/public` directory is public to anyone who can reach the site. Never put real album files, keys or configuration in the source tree.

### Back up, restore or upgrade

1. Record the version with `node manage.mjs --version`. Stop the launcher and wait for PostgreSQL to shut down. Save an encrypted copy of the entire private installation directory, including hidden files and permissions. If using R2, also make a consistent copy of the bucket. An exported album is a keepsake. Memberships, change history and server settings require the full backup.
2. To restore, copy the stopped backup to a new private directory owned by the operating user. Point `LIFESTORY_HOME` at it. Use the same PostgreSQL major version, application version and storage settings. Run `node manage.mjs start`. Check a photo, a recording and a download before relying on the copy.
3. For updates, keep the previous source and stopped backup. Install and build the new source, then run `node manage.mjs migrate` with the server stopped. Start normally. Startup checks for pending migrations. It will tell you if you missed this step. Migrations run in order, one transaction per file. If recovery is needed, restore the previous source and backup together.

If the computer lost power, try `node manage.mjs start` again. PostgreSQL handles recovery. If the launcher reports an already running database, check for another LifeStory session. Only if the web app has exited, run `node manage.mjs stop-db` with the same data directory and then start again. Never delete the PostgreSQL process file by hand. If startup still fails, check the private `postgres.log` locally.

To import a single photo to the first family album, run `node manage.mjs import /path/to/photo.jpg /path/to/details.json` while the server is running. Use a JSON file with `title`, `taken`, `place` and `caption` strings. Optional `format` is `original`, `scan`, `rephoto` or `unknown`. Use `digitized` for a separate scan date. A repeated import of the same file is detected.

## Optional network setup

Keep the database socket and Node listener private. Use a dedicated account and an HTTPS reverse proxy in front of the loopback port. Only serve the expected hostname. Forward the original Host and HTTPS scheme, replace the client IP header, allow at least 17 MiB for multipart uploads and stream downloads. Never cache authenticated responses. Exclude sign-in links, cookies, request bodies and query strings from logs. Browser microphone access on a phone needs a secure origin.

Stop the launcher. Edit only the relevant fields of the private `config.json`. Preserve all generated keys. Set `origin` to the exact external HTTPS origin, with no trailing slash or path. The `port` field stays the internal loopback port. Set `trustProxy` to true only if the proxy overwrites `X-Real-IP` with a trusted address and untrusted clients cannot reach the listener. Otherwise mail request limits share one local identity. An origin change invalidates existing owner and demo sessions. Restart before creating invitations. Test with fictional content before inviting anyone.

Example nginx location inside an HTTPS virtual host, using the default internal port.

```nginx
location / {
    client_max_body_size 18m;
    proxy_pass http://127.0.0.1:3187;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-Proto https;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 900s;
}
```

- **Private Cloudflare R2**. Choose `storage` value `r2` on a fresh installation before uploading media. Provide `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` to the launcher via the service environment. Use a private bucket dedicated to this installation and a key restricted to its objects. Media viewing links last 60 seconds. A copied URL can be used during that time. Originals and exports pass through the app. Changing the setting does not move existing files.
- **Resend**. With an HTTPS origin, set `mail` to `resend` and add `sender` with your verified sending address. Pass a restricted `RESEND_API_KEY` through the service environment. This enables one-time demo links by email. Leave `mail` set to `disabled` to use only the local commands.
- **Waitlist**. Leave `waitlist` set to `false` for a private album. Setting it to `true` with Resend enables a separate double opt-in list for your own site. A demo request never enrolls a person. Neither action grants private album access. There is no mailing-list dashboard.
- **Contact**. Set `contact` to a short public instruction for privacy requests, such as “Email the family archivist at albums@example.org.” It appears on the privacy page. Leave it empty for the default instructions.

Use a service manager or your shell to supply the optional variables. Keep environment files out of `web/`. Check and adapt the on-screen privacy notice and contact information for your setup, especially retention, optional providers and backups.

## Development and source

See [Contributing](CONTRIBUTING.md) for tests, the source download, optional media generation and the MCP tools. The app uses Next.js, PostgreSQL and a private media store. The SQL directory name reflects the migration format. The local setup does not require a Supabase account.

[GNU AGPL version 3 only](LICENSE) covers the application. Section 13 covers offering corresponding source to users who interact with a modified version over a network. This build includes a source download. Read [the distribution notes](NOTICE) and keep the download current with any changes. The offline album viewer remains [MIT licensed](web/vendor/lifestory-album/LICENSE). The software licenses do not grant permission to share anyone’s album contents.
