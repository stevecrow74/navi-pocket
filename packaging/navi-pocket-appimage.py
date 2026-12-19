#!/usr/bin/env python3
"""Build a small AppImage-style launcher for Navi Pocket on Linux.

The AppImage is intentionally different from a monolithic Electron bundle: it
bundles only the app (a Python package, web UI and launcher) and uses the
system Chromium-like browser in app-window mode.  On Raspberry Pi OS Trixie
Chromium is installed from Raspberry Pi packages, so this keeps the AppImage
tiny while providing hardware-accelerated audio/video and a modern UI.

Run:
    python3 packaging/navi-pocket-appimage.py --output dist/NaviPocket-0.1.0-aarch64.AppImage
"""

from __future__ import annotations

import argparse
import os
import shutil
import stat
import subprocess
import sys
import tempfile
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
RUNTIME_URL = "https://github.com/AppImage/type2-runtime/releases/download/continuous/runtime-aarch64"

LAUNCHER = r'''#!/bin/sh
# Navi Pocket AppImage launcher.
# Chromium runs in an app window while a private, loopback-only Python host
# serves the UI and handles authenticated Subsonic/Navidrome requests.
set -eu

APPDIR="${APPDIR:-$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)}"
export NAVI_POCKET_APPDIR="$APPDIR"
export PYTHONPATH="$APPDIR/usr/lib/navi-pocket${PYTHONPATH:+:$PYTHONPATH}"
export NAVI_POCKET_LAUNCHED=1

PYTHON="${NAVI_POCKET_PYTHON:-python3}"
if ! command -v "$PYTHON" >/dev/null 2>&1; then
  echo "Navi Pocket needs Python 3 on this system. Install python3 (and the Chromium browser) and try again." >&2
  exit 127
fi

exec "$PYTHON" -m navi_pocket.desktop "$@"
'''

DESKTOP = '''[Desktop Entry]
Type=Application
Name=Navi Pocket
GenericName=Music player
Comment=Lightweight Navidrome and Subsonic music client
Exec=navi-pocket
Icon=navi-pocket
Terminal=false
Categories=AudioVideo;Audio;Player;
Keywords=music;navidrome;subsonic;player;playlist;lyrics;equalizer;
StartupWMClass=navi-pocket
'''

APPSTREAM = '''<?xml version="1.0" encoding="UTF-8"?>
<component type="desktop-application">
  <id>io.github.navipocket.NaviPocket</id>
  <name>Navi Pocket</name>
  <summary>Lightweight Navidrome and Subsonic client</summary>
  <metadata_license>MIT</metadata_license>
  <project_license>MIT</project_license>
  <description>
    <p>Navi Pocket is a pocket-sized client for Navidrome and Subsonic-compatible servers.</p>
    <p>Browse album artists and folders, play recently added music and playlists, fetch lyrics, read band information, search Songsterr for bass tabs and tune the sound with a 10-band equalizer.</p>
  </description>
  <launchable type="desktop-id">navi-pocket.desktop</appdata>
</component>
'''


def run(command: list[str], *, cwd: Path | None = None) -> None:
    print("+", " ".join(command), flush=True)
    subprocess.run(command, cwd=cwd, check=True)


def make_png_icon(source_svg: Path, target_png: Path) -> None:
    """Render the SVG favicon to a 256 px PNG using already-installed tools."""
    target_png.parent.mkdir(parents=True, exist_ok=True)
    try:
        from PIL import Image

        # A compact hand-drawn icon that matches the UI mark, using Pillow so
        # the build doesn't depend on a specific SVG renderer.
        size = 256
        image = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        from PIL import ImageDraw

        draw = ImageDraw.Draw(image)
        draw.rounded_rectangle((20, 20, 236, 236), radius=52, fill=(255, 179, 92, 255))
        draw.rounded_rectangle((34, 34, 222, 222), radius=44, outline=(255, 207, 143, 255), width=4)
        dark = (35, 25, 13, 255)
        draw.line([(86, 172), (86, 91), (116, 95)], fill=dark, width=17, joint="curve")
        draw.arc((86, 96, 160, 176), start=180, end=40, fill=dark, width=17)
        draw.line([(158, 130), (158, 174), (188, 166)], fill=dark, width=17, joint="curve")
        draw.ellipse((62, 159, 98, 195), fill=dark)
        draw.ellipse((166, 151, 202, 187), fill=dark)
        image.save(target_png)
        return
    except Exception:
        pass
    # Last resort: a minimal valid PNG (256x256) without external assets.
    import struct
    import zlib

    width = height = 256
    rows = []
    for y in range(height):
        row = bytearray([0])
        for x in range(width):
            row += bytes((255, 179, 92) if 20 <= x <= 236 and 20 <= y <= 236 else (24, 27, 30))
        rows.append(bytes(row))
    raw = b"".join(rows)

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)

    target_png.write_bytes(
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def build_appdir(appdir: Path, version: str, output: Path, runtime: Path) -> None:
    if appdir.exists():
        shutil.rmtree(appdir)
    appdir.mkdir(parents=True)
    usr = appdir / "usr"
    (appdir / "usr/bin").mkdir(parents=True)
    (appdir / "usr/share/applications").mkdir(parents=True)
    (appdir / "usr/share/icons/hicolor/256x256/apps").mkdir(parents=True)
    (appdir / "usr/share/metainfo").mkdir(parents=True)
    lib = appdir / "usr/lib/navi-pocket"
    (lib / "navi_pocket").mkdir(parents=True)

    # Copy only the runtime source (not __pycache__) and make a byte-compiled
    # copy for fast first start on a Pi.
    shutil.copy2(ROOT / "navi_pocket/__init__.py", lib / "navi_pocket/__init__.py")
    for name in ("subsonic.py", "enrich.py", "config.py", "server.py", "desktop.py"):
        shutil.copy2(ROOT / "navi_pocket" / name, lib / "navi_pocket" / name)
    shutil.copytree(ROOT / "navi_pocket/static", lib / "navi_pocket/static")
    (lib / "navi-pocket").write_text(LAUNCHER, encoding="utf-8")
    os.chmod(lib / "navi-pocket", 0o755)

    # AppImage's AppRun is the entrypoint when mounted/AppImage-extracted.
    (appdir / "AppRun").write_text(
        "#!/bin/sh\nAPPDIR=${APPDIR:-$(CDPATH= cd -- \"$(dirname -- \"$0\")\" && pwd)}\nexport APPDIR\nexec \"$APPDIR/usr/lib/navi-pocket/navi-pocket\" \"$@\"\n",
        encoding="utf-8",
    )
    os.chmod(appdir / "AppRun", 0o755)
    # A navigable copy in usr/bin for extracted use.
    (usr / "bin/navi-pocket").symlink_to("../lib/navi-pocket/navi-pocket")

    desktop_path = appdir / "navi-pocket.desktop"
    desktop_path.write_text(DESKTOP, encoding="utf-8")
    (usr / "share/applications/navi-pocket.desktop").write_text(DESKTOP, encoding="utf-8")
    (usr / "share/metainfo/io.github.navipocket.NaviPocket.appdata.xml").write_text(APPSTREAM, encoding="utf-8")

    icon_svg = appdir / "navi-pocket.svg"
    shutil.copy2(ROOT / "navi_pocket/static/icon.svg", icon_svg)
    icon_png = appdir / "navi-pocket.png"
    make_png_icon(icon_svg, icon_png)
    shutil.copy2(icon_png, usr / "share/icons/hicolor/256x256/apps/navi-pocket.png")
    (usr / "share/icons/hicolor/scalable/apps").mkdir(parents=True, exist_ok=True)
    shutil.copy2(ROOT / "navi_pocket/static/icon.svg", usr / "share/icons/hicolor/scalable/apps/navi-pocket.svg")

    # Precompile bytecode using the target Python on this machine; failures
    # are harmless (plain source runs on the Pi's likely newer/older Python).
    try:
        run([sys.executable, "-m", "compileall", "-q", str(lib)])
    except subprocess.CalledProcessError:
        print("byte compilation skipped")

    # SquashFS — AppImage type 2 payload.  zstd is supported by the current
    # type2 runtime (including its internal extractor).  `-all-root` keeps
    # ownership deterministic regardless of the build user.
    squash = appdir.parent / f"{output.name}.squashfs"
    if squash.exists():
        squash.unlink()
    run(["mksquashfs", str(appdir), str(squash), "-noappend", "-comp", "zstd", "-Xcompression-level", "19", "-b", "1M", "-no-xattrs", "-no-fragments", "-all-root"])

    runtime = runtime.resolve()
    if not runtime.exists():
        raise FileNotFoundError(runtime)
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("wb") as target:
        target.write(runtime.read_bytes())
        with squash.open("rb") as source:
            shutil.copyfileobj(source, target, 1024 * 1024)
    os.chmod(output, 0o755)
    squash.unlink()
    print(f"built {output} ({output.stat().st_size / 1024 / 1024:.1f} MiB)")


def fetch_runtime(path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists() and path.stat().st_size > 100_000:
        return
    print(f"downloading AppImage runtime: {RUNTIME_URL}", flush=True)
    request = urllib.request.Request(RUNTIME_URL, headers={"User-Agent": "NaviPocket-packager"})
    with urllib.request.urlopen(request, timeout=120) as response:
        with path.open("wb") as target:
            shutil.copyfileobj(response, target, 1024 * 1024)
    os.chmod(path, 0o755)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=ROOT / "dist" / "NaviPocket-0.1.0-aarch64.AppImage")
    parser.add_argument("--runtime", type=Path, default=ROOT / ".build" / "runtime-aarch64")
    parser.add_argument("--appdir", type=Path, default=ROOT / ".build" / "NaviPocket.AppDir")
    parser.add_argument("--no-runtime-download", action="store_true")
    args = parser.parse_args()

    version = "0.1.0"
    if not args.no_runtime_download:
        fetch_runtime(args.runtime)
    if not args.runtime.exists():
        raise SystemExit(f"AppImage runtime missing: {args.runtime}")
    build_appdir(args.appdir, version, args.output, args.runtime)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
