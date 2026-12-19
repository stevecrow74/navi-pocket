"""Desktop entry point: start the local UI host and open it fullscreen.

The bundled AppImage uses the system Chromium in kiosk mode so it stays small
(the app itself is ~100 KiB) and uses the Pi's hardware-accelerated audio/browser
stack. ``NAVI_POCKET_BROWSER`` can override the browser command; if none is
available the system default browser is used instead.
"""

from __future__ import annotations

import argparse
import os
import shutil
import signal
import subprocess
import sys
import tempfile
import threading
import time
from pathlib import Path
from typing import Any

from . import APP_NAME, __version__
from .server import create_server


BROWSER_CANDIDATES = (
    "chromium",
    "chromium-browser",
    "google-chrome-stable",
    "google-chrome",
    "brave-browser",
    "microsoft-edge",
)


def find_browser() -> str | None:
    override = os.environ.get("NAVI_POCKET_BROWSER")
    if override:
        return shutil.which(override) or override
    for name in BROWSER_CANDIDATES:
        found = shutil.which(name)
        if found:
            return found
    return None


def browser_arguments(browser: str, url: str, profile_dir: str) -> list[str]:
    executable = Path(browser).name.lower()
    args = [browser]
    if "firefox" in executable:
        # Firefox's kiosk flag starts fullscreen without browser chrome.
        args += ["--new-instance", "--kiosk", "--profile", str(Path(profile_dir) / "firefox")]
        if os.path.exists("/usr/lib/firefox-esr/firefox-esr"):
            args.append("--no-remote")
        args.append(url)
        return args
    args += [
        "--kiosk",
        f"--user-data-dir={Path(profile_dir) / 'chromium'}",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-features=Translate,MediaRouter",
        "--class=navi-pocket",
    ]
    if not (os.environ.get("WAYLAND_DISPLAY") or os.environ.get("DISPLAY")):
        args.append("--headless=new")
        # Headless fallback allows scripted smoke tests; normally a display is present.
    if os.environ.get("NAVI_POCKET_NO_SANDBOX") == "1" or os.geteuid() == 0:
        args.append("--no-sandbox")
    args.append(url)
    return args


def external_browser_arguments(browser: str, url: str, profile_dir: str) -> list[str]:
    executable = Path(browser).name.lower()
    profile = Path(profile_dir)
    if "firefox" in executable:
        return [
            browser,
            "--new-instance",
            "--no-remote",
            "--profile",
            str(profile / "songsterr-firefox"),
            "--new-window",
            url,
        ]
    args = [
        browser,
        f"--user-data-dir={profile / 'songsterr-chromium'}",
        "--no-first-run",
        "--no-default-browser-check",
        "--new-window",
    ]
    if os.environ.get("NAVI_POCKET_NO_SANDBOX") == "1" or os.geteuid() == 0:
        args.append("--no-sandbox")
    args.append(url)
    return args


def _profile_directory() -> str:
    base = Path(os.environ.get("XDG_DATA_HOME") or (Path.home() / ".local/share")) / "navi-pocket" / "browser"
    base.mkdir(parents=True, exist_ok=True)
    return str(base)


def launch_browser(url: str) -> subprocess.Popen[Any] | None:
    browser = find_browser()
    if not browser:
        # As a fallback, open the UI in the desktop's configured browser.
        try:
            import webbrowser

            webbrowser.open(url)
        except Exception:
            print(f"No Chromium browser was found. Open {url} in a browser.", file=sys.stderr)
        return None
    profile = _profile_directory()
    command = browser_arguments(browser, url, profile)
    try:
        return subprocess.Popen(command, env=os.environ.copy())
    except FileNotFoundError:
        print(f"Could not launch {browser}; open {url} in a browser.", file=sys.stderr)
        return None


def open_external_browser(url: str) -> None:
    browser = find_browser()
    if not browser:
        import webbrowser

        if not webbrowser.open(url, new=1):
            raise RuntimeError("Could not open Songsterr in a browser")
        return
    profile_dir = _profile_directory()
    if "firefox" in Path(browser).name.lower():
        (Path(profile_dir) / "songsterr-firefox").mkdir(parents=True, exist_ok=True)
    command = external_browser_arguments(browser, url, profile_dir)
    try:
        subprocess.Popen(command, env=os.environ.copy())
    except OSError as exc:
        raise RuntimeError(f"Could not launch {browser}: {exc}") from exc


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=f"{APP_NAME} desktop launcher")
    parser.add_argument("--port", type=int, default=int(os.environ.get("NAVI_POCKET_PORT", "0")))
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--version", action="version", version=f"{APP_NAME} {__version__}")
    args = parser.parse_args(argv)

    # The browser talks only to the loopback host.  The port is ephemeral by
    # default so multiple sessions on the same Pi don't collide.
    server = create_server("127.0.0.1", args.port)
    server.external_url_opener = open_external_browser
    url = f"http://127.0.0.1:{server.port}/"
    print(f"{APP_NAME} {__version__} listening at {url}", flush=True)

    browser: subprocess.Popen[Any] | None = None
    stop = threading.Event()

    def handle_signal(signum: int, frame: Any) -> None:
        stop.set()

    signal.signal(signal.SIGTERM, handle_signal)
    signal.signal(signal.SIGINT, handle_signal)

    server_thread = threading.Thread(target=server.serve_forever, daemon=True)
    server_thread.start()

    try:
        if not args.no_browser:
            browser = launch_browser(url)
        while not stop.is_set():
            if server.close_requested.is_set():
                break
            if browser is not None and browser.poll() is not None:
                break
            time.sleep(0.25)
    finally:
        stop.set()
        if browser is not None and browser.poll() is None:
            browser.terminate()
            try:
                browser.wait(timeout=5)
            except subprocess.TimeoutExpired:
                browser.kill()
        server.shutdown()
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
