# Navi Pocket

**A lightweight desktop music player for Navidrome and Subsonic-compatible servers.**

Navi Pocket pairs a small Python host with a dependency-free web interface. On Raspberry Pi, it runs in the system browser to provide responsive playback and a hardware-accelerated audio equalizer—without bundling a browser engine.

## Features

- **Library browsing** — recently added albums, album artists, folders, and playlists
- **Playback controls** — queue management, shuffle, repeat, favourites, volume, and seeking
- **Lyrics** — server-provided lyrics or LRCLIB results, with timed highlighting and scrolling
- **Now Playing** — track details and live lyrics in separate, side-by-side panes
- **Internet radio** — station browsing and available live-track information
- **Artist information** — biographies, images, links, and similar artists
- **Songsterr bass tabs** — search for the playing track in a separate browser window
- **10-band equalizer** — adjustable bands and presets, powered by Web Audio
- **Themes** — Dark, Light, and Raspberry Pi
- **Multiple servers** — save and switch between local or hosted server profiles

## Install

The provided AppImage targets **64-bit ARM (aarch64)** systems, including Raspberry Pi OS Trixie.

1. Install Python 3 and Chromium if they are not already available:

   ```bash
   sudo apt install python3 chromium
   ```

2. Make the AppImage executable and launch it:

   ```bash
   chmod +x NaviPocket-0.1.0-aarch64.AppImage
   ./NaviPocket-0.1.0-aarch64.AppImage
   ```

   If running from the project directory, the file is in `dist/`:

   ```bash
   chmod +x dist/NaviPocket-0.1.0-aarch64.AppImage
   ./dist/NaviPocket-0.1.0-aarch64.AppImage
   ```

3. Choose **Connect a server**, then enter your server URL, username, and password. Both local addresses (such as `http://192.168.1.20:4533`) and HTTPS URLs are supported.

If FUSE is unavailable, use AppImage's extract-and-run mode:

```bash
APPIMAGE_EXTRACT_AND_RUN=1 ./dist/NaviPocket-0.1.0-aarch64.AppImage
```

## Using the player

Choose a theme with the sun icon in the top bar. Open **Now Playing** from the player to view track details alongside lyrics; timed lyrics follow playback. Songsterr searches open in a regular browser window, which you can close to return to Navi Pocket.

### Keyboard shortcuts

| Shortcut | Action |
|---|---|
| `/` | Focus library search |
| `Space` | Play or pause |
| `Shift` + `←` / `→` | Previous or next track |
| `S` | Toggle shuffle |
| `E` | Open the equalizer |
| `L` | Open lyrics |
| `N` | Open Now Playing |

## Development

Navi Pocket has no third-party Python or JavaScript runtime dependencies.

Start the application:

```bash
# Open the UI in the default browser
python3 -m navi_pocket.server

# Launch a fullscreen desktop window
python3 -m navi_pocket.desktop
```

Run the test suite:

```bash
python3 -m unittest tests.test_navi_pocket -v
```

For local development with a mock Subsonic server, start it in one terminal:

```bash
python3 scripts/mock_subsonic.py --port 4533 --user demo --password demo
```

Then connect Navi Pocket to `http://127.0.0.1:4533` using `demo` / `demo`.

### Build the AppImage

```bash
python3 packaging/navi-pocket-appimage.py
```

The builder creates `dist/NaviPocket-0.1.0-aarch64.AppImage`. It downloads the official arm64 AppImage type 2 runtime when needed and packages the application in a zstd-compressed SquashFS image. The system browser is used at runtime, keeping the AppImage small.

### Project structure

| Location | Description |
|---|---|
| `navi_pocket/server.py` | Local HTTP host, JSON API, and media proxy |
| `navi_pocket/desktop.py` | Desktop launcher and browser window management |
| `navi_pocket/subsonic.py` | Subsonic/OpenSubsonic API client |
| `navi_pocket/enrich.py` | Lyrics, artist information, and radio metadata |
| `navi_pocket/static/` | HTML, CSS, and vanilla JavaScript interface |
| `scripts/mock_subsonic.py` | Mock server for development and testing |
| `packaging/navi-pocket-appimage.py` | AppImage packaging script |

## Configuration and privacy

Server profiles and player settings are stored on the device in `~/.config/navi-pocket/config.json`. The configuration file is created with `0600` permissions; server passwords are stored locally in this file. The application host listens only on `127.0.0.1`, and media is relayed through a same-origin `/navi-media/` proxy for Web Audio processing.

Set `NAVI_POCKET_HOME` to use a different configuration directory, or `NAVI_POCKET_BROWSER` to choose a browser executable.
