# Try LifeStory on an Ubuntu server

Use this guide to try a private album on a VPS through an SSH tunnel. The app listens on the server's loopback address. PostgreSQL uses its own directory and Unix socket. No public web port, domain, email provider or cloud storage is required.

Use an ordinary Linux account. Run the guide under a dedicated account for a long-lived installation. Do not use root, an existing application directory or an existing PostgreSQL data directory. Only use fictional content for this trial.

## 1. Check the tools

Download `lifestory-source.zip` and `SHA256SUMS` from the [same release](https://github.com/digital-rain-tech/lifestory/releases/latest) into a new directory. Check the download and extract it. The following commands use the named release asset.

```sh
sha256sum -c SHA256SUMS
unzip -q lifestory-source.zip
cd lifestory
sh check.sh
```

The check lists missing tools before you download dependencies. It does not install packages or start services. This release was tested on Ubuntu 22.04.5 LTS x86-64 with Node.js 22.24.0, pnpm 10.34.5 and PostgreSQL 17.12.

- Use a [supported Node.js release](https://nodejs.org/en/download) at least 22.18. Check with `node --version`. If the system Node is older, put your user installation first on PATH.
- Use [pnpm](https://pnpm.io/installation) 10.34.5. To install it in a user directory with npm, run the following commands after selecting Node. Skip this if the right version is already available.

```sh
npm install --prefix "$HOME/.local/share/lifestory-tools" --no-audit --no-fund --ignore-scripts pnpm@10.34.5
export PATH="$HOME/.local/share/lifestory-tools/node_modules/.bin:$PATH"
```

- Install the **server and client tools** for PostgreSQL 17. The Ubuntu 22.04 default major version is too old. See the [official Ubuntu instructions](https://www.postgresql.org/download/linux/ubuntu/) for the versioned packages `postgresql-17` and `postgresql-client-17`. If this server runs other databases, ask its administrator for an independent tool directory. System package installation can create a separate system service. LifeStory needs only the binaries and support files. Leave other databases alone.

For a standard package installation put PostgreSQL 17 first on PATH. If your tools are in a private directory, substitute its bin directory. Set the same PATH in each server terminal.

```sh
export PATH="/usr/lib/postgresql/17/bin:$PATH"
sh check.sh
```

## 2. Start the fictional album

Choose a new, short data path outside the source directory. The example below uses port 3187. If that port is already in use on either machine, choose a free unprivileged port and replace 3187 everywhere below before initialization.

```sh
umask 077
export LIFESTORY_HOME="$HOME/ls-trial"
export LIFESTORY_PORT=3187
pnpm --dir web install --frozen-lockfile --ignore-scripts
NEXT_TELEMETRY_DISABLED=1 pnpm --dir web build
node manage.mjs init --example
node manage.mjs start
```

Keep the server terminal open. For an empty installation, initialize a different directory without `--example`. Never initialize over an existing album. You only need the install, build and initialization steps once for a new release and data directory.

## 3. Open it from your laptop

In a second terminal on your laptop, substitute your usual SSH destination and SSH options. This command opens a second shell and forwards the port only on your own computer.

```sh
ssh -o ExitOnForwardFailure=yes -L 127.0.0.1:3187:127.0.0.1:3187 account@server
```

In that shell, return to the directory with `manage.mjs`. Set the same PATH and data directory as in the first shell. Create a temporary owner code.

```sh
export LIFESTORY_HOME="$HOME/ls-trial"
node manage.mjs code
```

On the laptop open [the album](http://127.0.0.1:3187/album). Use the exact address, including 127.0.0.1. Paste the five-minute owner code into the sign-in form. It grants access to all albums in this installation. Keep this code to yourself.

Try both example albums. Download one, extract the ZIP and open `index.html` offline. For a separate rehearsal with disposable data, run `pnpm --dir web test:host` after building. It creates a temporary instance and checks startup, login, sample albums, downloads, a stopped backup at a second path and an empty install.

The tunnel only works on your laptop. A relative opening a loopback link elsewhere would reach their own device. For shared access, set up an [HTTPS origin and reverse proxy](README.md#optional-network-setup) before issuing invitations.

## 4. Stop or upgrade

Press Ctrl+C in the first terminal and wait for the database to stop. Close the second SSH connection. The data directory remains private on the VPS. To resume, set the same PATH and `LIFESTORY_HOME`, start the launcher again and reopen the tunnel.

If an SSH session dropped and the web process has already exited, `node manage.mjs stop-db` can stop this installation’s remaining PostgreSQL process. Use the same `LIFESTORY_HOME`. After a reboot, try normal startup and let PostgreSQL recover.

For an upgrade, first make a stopped backup. Use a clean source folder and follow the [upgrade and restore steps](README.md#back-up-restore-or-upgrade). Keep the data on the same PostgreSQL major version. If the browser reports a different host or port, check the saved origin and the tunnel address. If the source download is stale, rebuild from the intended release. Never send your config file or sign-in code with a support request.
