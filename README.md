# Context Highlighter

Play a recording (a lecture, a meeting, a podcast) and see the matching passage of your documents highlighted as it plays. Each session holds one audio or video file, one or more PDFs, and a navigation table that says which passage belongs to which moment.

## How it works

1. Give an AI your recording and documents with the prompt in [`navigation-prompt.md`](navigation-prompt.md). It returns one zip with the PDFs, the recording and a `navigation.md` table.
2. Create a session in the app and upload that zip.
3. Press play. The app scrolls to the right page and highlights the passage for the current moment. Your position is saved, so you can continue later.

## What the player does

- **Follows the recording.** The passage for the current moment is highlighted and the rest of the page steps back. The view glides to it. Turn **Follow** off to read on your own.
- **Shows documents side by side.** When a moment is covered by more than one PDF, the **All** tab shows them next to each other. Each one is the whole document and scrolls on its own, so you can read ahead in one while the other stays put. In a window narrower than about 900 px they are stacked, one page each.
- **One tab per PDF.** A file's tab shows that file alone, page by page, with previous and next buttons and zoom.
- **Puts pictures in focus.** When the highlighted passage is the caption of a picture, the picture is framed and kept clear together with it. This works for images embedded in the PDF whose caption or title sits directly above or below them. The prompt asks the AI to quote the caption while a picture is being explained.
- **Lets you jump around.** Every passage on a page is underlined: click one to move the recording there. The list on the left has every moment with its topic, and a filter. The timeline at the bottom has one coloured block per passage.
- **Keyboard:** `Space` plays or pauses, `←` `→` move 5 seconds, `↑` `↓` go to the previous or next passage.
- **Drive** lists every file of every session, with a preview and a download button.
- **Light and dark** theme, and animations that follow your system's "reduce motion" setting.

## Install

Pick one of the two ways. Docker is the easier one: it needs nothing else on your computer and starts again by itself after a restart.

### Option 1: with Docker (recommended)

You need [Docker Desktop](https://www.docker.com/products/docker-desktop/) installed and running, and [Git](https://git-scm.com/downloads).

1. Download the code:

   ```sh
   git clone https://github.com/MohanViswagnaMR/Context-highlighter.git
   cd Context-highlighter
   ```

2. Build and start the app:

   ```sh
   docker compose up -d --build
   ```

   The first build takes a minute or two.

3. Open http://localhost:4000 in your browser.

Useful commands, run from the same folder:

| To do this | Run |
|---|---|
| Check that it is running | `docker compose ps` |
| See the server log | `docker compose logs -f` |
| Stop the app (your data is kept) | `docker compose down` |
| Start it again | `docker compose up -d` |
| Update to the newest version | `git pull`, then `docker compose up -d --build` |

Do not run `docker compose down -v`: the `-v` deletes the data volume with all your sessions and files.

### Option 2: with Node.js, no Docker

You need [Node.js](https://nodejs.org/) 24 or newer (`node --version` shows yours) and [Git](https://git-scm.com/downloads).

1. Download the code:

   ```sh
   git clone https://github.com/MohanViswagnaMR/Context-highlighter.git
   cd Context-highlighter
   ```

2. Install what the app needs:

   ```sh
   npm install
   ```

3. Start the app:

   ```sh
   npm start
   ```

4. Open http://localhost:8080 in your browser.

The app runs as long as that terminal window stays open. Press `Ctrl` + `C` to stop it.
To use another port, start it with `PORT=3000 npm start`.
To update, run `git pull`, then `npm install`, then start it again.

### If it does not start

- **"port is already allocated" or "address already in use":** another program uses that port. Change the port (see [Settings](#settings)) and start again.
- **"Cannot connect to the Docker daemon":** Docker Desktop is not running. Open it, wait until it says it is running, then try again.
- **"No such built-in module: node:sqlite":** your Node.js is too old. Install version 24 or newer.

## Install as an app on your device

Once the site opens in your browser, you can install it so it gets its own window and icon.

- **Chrome or Edge (computer):** click the **Install** button in the top bar of the home page, then confirm. If the button is not there, the app is already installed, or use the install icon at the right end of the address bar.
- **Chrome (Android):** tap the **Install** button, or the browser menu → Add to Home screen.
- **Safari (Mac):** File → Add to Dock.
- **Safari (iPhone, iPad):** Share → Add to Home Screen.
- **Firefox:** does not support installing web apps.

Installing works on `http://localhost` and on any `https://` address. It does not work on a plain `http://` address of another computer.
To remove the app again, open it, then use the menu (⋮) → Uninstall, or delete it like any other app.

## Settings

| Variable | Default | What it does |
|---|---|---|
| `PORT` | `8080` | Port the server listens on. |
| `HOST` | `127.0.0.1` | Address the server listens on. |
| `DATA_DIR` | `./data` | Where the database and the uploaded files are kept. |

In Docker the app listens on 8080 inside the container, and `docker-compose.yml` publishes it on port 4000 of your computer. To use another port, change the first number in `127.0.0.1:4000:8080`.

## Files you can upload

- Documents: `pdf`
- Recording: `mp3`, `m4a`, `wav`, `ogg`, `mp4`, `webm`, `mov`
- Navigation table: `md`, `txt`
- Or one `zip` that holds all of them

A file can be up to 2 GB.

## Your data

Everything stays on your computer: a SQLite database and the uploaded files, in `./data` (or in the `data` Docker volume). Back up that folder or volume to keep your sessions.

## Security

**The app has no login.** By default only your own computer can open it. Before you put it on the internet (a tunnel, a reverse proxy, a public address), add a login in front of it, for example Cloudflare Access. Otherwise anyone with the link can see, upload and delete your files.

## Using it over the internet

The app is built for one computer, but it works through a tunnel or a reverse proxy (for example a Cloudflare Tunnel pointing at `http://localhost:4000`, with no `/` at the end).

- The first visit downloads the PDF engine (about 2 MB) and the documents, and shows a loading animation with the progress while it does.
- After that the browser keeps them: the PDF engine for a week, and documents and recordings for as long as the file stays the same. Later visits only ask for the page itself and the session data.
- Read the [Security](#security) section first.

## Development

```sh
npm test
```

| Path | What it is |
|---|---|
| `server.js` | The whole server: pages, uploads, sessions API. No framework. |
| `public/index.html` | The whole interface. |
| `public/nav.js` | Reads the navigation table and finds quotes in a PDF page. |
| `public/zip.js` | Unpacks an uploaded zip in the browser. |
| `test.js` | Tests for `nav.js`. |
