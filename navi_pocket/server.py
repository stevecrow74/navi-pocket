"""Dependency-free local web host for the Navi Pocket interface.

The UI is served from 127.0.0.1 on an ephemeral port.  A same-origin JSON API
handles authenticated Subsonic calls, artwork/stream redirects, and external
lyrics/band metadata so the browser never has to deal with CORS or credentials.
"""

from __future__ import annotations

import argparse
import json
import mimetypes
import os
import re
import secrets
import socket
import threading
import urllib.error
import urllib.parse
import urllib.request
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Callable

from . import APP_NAME, __version__
from .config import DEFAULT_CONFIG, config_dir, load_config, save_config
from .enrich import Enrichment, RadioEnricher, probe_icecast_metadata
from .subsonic import SubsonicClient, SubsonicError, _list


STATIC_DIR = Path(__file__).with_name("static")


def _json_body(handler: BaseHTTPRequestHandler) -> dict[str, Any]:
    try:
        length = int(handler.headers.get("Content-Length", "0"))
    except ValueError:
        length = 0
    if length <= 0:
        return {}
    if length > 4 * 1024 * 1024:
        raise ValueError("Request is too large")
    raw = handler.rfile.read(length)
    try:
        value = json.loads(raw.decode("utf-8"))
    except (UnicodeDecodeError, json.JSONDecodeError) as exc:
        raise ValueError("Request body must be valid JSON") from exc
    return value if isinstance(value, dict) else {}


def _public_profile(profile: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": profile.get("id"),
        "name": profile.get("name") or profile.get("url") or "Server",
        "url": profile.get("url"),
        "username": profile.get("username"),
    }


def _normalize_url(url: str, label: str = "server") -> str:
    url = (url or "").strip()
    if not url:
        raise ValueError(f"Enter a valid http:// or https:// {label} URL")
    if "://" not in url:
        # An explicit scheme like javascript: must not be converted into a host.
        if re.match(r"^[a-z][a-z0-9+.-]*:", url, re.I):
            raise ValueError(f"Enter a valid http:// or https:// {label} URL")
        url = "http://" + url
    parsed = urllib.parse.urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        raise ValueError(f"Enter a valid http:// or https:// {label} URL")
    return url.rstrip("/")


def _validated_url(url: str, label: str) -> str:
    """Accept host:port shorthand, but reject explicit non-HTTP schemes."""
    value = (url or "").strip()
    if not value:
        return ""
    return _normalize_url(value, label=label)


def _normalize_song(song: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(song.get("id", "")),
        "title": song.get("title") or "Unknown title",
        "artist": song.get("artist") or song.get("displayArtist") or "Unknown artist",
        "albumArtist": song.get("albumArtist") or song.get("displayArtist") or song.get("artist") or "Unknown artist",
        "album": song.get("album") or "",
        "albumId": str(song.get("albumId") or ""),
        "artistId": str(song.get("artistId") or ""),
        "coverArt": str(song.get("coverArt") or ""),
        "duration": song.get("duration") or 0,
        "track": song.get("track") or 0,
        "discNumber": song.get("discNumber") or 1,
        "year": song.get("year") or "",
        "genre": song.get("genre") or "",
        "bitRate": song.get("bitRate") or 0,
        "suffix": song.get("suffix") or "",
        "contentType": song.get("contentType") or "",
        "starred": bool(song.get("starred")),
        "playCount": song.get("playCount") or 0,
        "path": song.get("path") or "",
        "isDir": bool(song.get("isDir")),
    }


def _safe_external_url(url: str) -> str | None:
    """Validate a user-supplied external URL before the loopback host fetches it."""
    url = (url or "").strip()
    if not url:
        return None
    if "://" not in url:
        # Host:port is valid shorthand; an explicit non-web scheme is not.
        if re.match(r"^[a-z][a-z0-9+.-]*:", url, re.I):
            return None
        url = "http://" + url
    try:
        parsed = urllib.parse.urlparse(url)
    except ValueError:
        return None
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None
    if any(ch in url for ch in ("\r", "\n", "\x00")):
        return None
    return url


def _normalize_radio(station: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(station.get("id") or ""),
        "name": station.get("name") or "Internet radio",
        "streamUrl": station.get("streamUrl") or "",
        "homepageUrl": station.get("homepageUrl") or "",
        "coverArt": str(station.get("coverArt") or ""),
    }


def _normalize_album(album: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(album.get("id", "")),
        "name": album.get("name") or album.get("title") or "Untitled album",
        "artist": album.get("artist") or "Unknown artist",
        "artistId": str(album.get("artistId") or ""),
        "coverArt": str(album.get("coverArt") or ""),
        "songCount": album.get("songCount") or 0,
        "duration": album.get("duration") or 0,
        "year": album.get("year") or "",
        "genre": album.get("genre") or "",
        "starred": bool(album.get("starred")),
        "created": album.get("created") or "",
        "playCount": album.get("playCount") or 0,
    }


def _normalize_artist(artist: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": str(artist.get("id", "")),
        "name": artist.get("name") or "Unknown artist",
        "coverArt": str(artist.get("coverArt") or ""),
        "albumCount": artist.get("albumCount") or 0,
        "starred": bool(artist.get("starred")),
    }


class AppState:
    def __init__(self) -> None:
        self.config = load_config()
        self.lock = threading.RLock()
        self.enrich = Enrichment()
        self.radio = RadioEnricher()

    # --- profiles ----------------------------------------------------------

    def profiles(self) -> list[dict[str, Any]]:
        return [_public_profile(p) for p in self.config.get("profiles", [])]

    def active_profile(self) -> dict[str, Any] | None:
        active = self.config.get("active_profile")
        for profile in self.config.get("profiles", []):
            if profile.get("id") == active:
                return profile
        return None

    def client_for(self, profile: dict[str, Any]) -> SubsonicClient:
        return SubsonicClient(
            profile.get("url", ""),
            profile.get("username", ""),
            profile.get("password", ""),
            client_name="NaviPocket",
        )

    def active_client(self) -> SubsonicClient:
        profile = self.active_profile()
        if not profile:
            raise ValueError("No server is connected yet")
        return self.client_for(profile)

    def add_or_update_profile(self, body: dict[str, Any]) -> dict[str, Any]:
        url = _normalize_url(str(body.get("url") or ""))
        username = str(body.get("username") or "").strip()
        password = str(body.get("password") or "")
        name = str(body.get("name") or "").strip()
        if not username:
            raise ValueError("Username is required")
        client = SubsonicClient(url, username, password)
        server_info = client.ping()  # validates connectivity + credentials

        with self.lock:
            profiles = self.config.setdefault("profiles", [])
            profile = next(
                (p for p in profiles if p.get("url") == url and p.get("username") == username),
                None,
            )
            if profile is None:
                profile = {"id": secrets.token_hex(8), "url": url, "username": username}
                profiles.append(profile)
            profile.update(
                {
                    "name": name or (server_info.get("friendlyName") or urllib.parse.urlparse(url).hostname or "Navidrome"),
                    "url": url,
                    "username": username,
                    "password": password,
                }
            )
            if body.get("activate", True):
                self.config["active_profile"] = profile["id"]
            save_config(self.config)
            return {
                "profile": _public_profile(profile),
                "serverInfo": server_info,
                "profiles": self.profiles(),
            }

    def delete_profile(self, profile_id: str) -> None:
        with self.lock:
            profiles = self.config.get("profiles", [])
            self.config["profiles"] = [p for p in profiles if p.get("id") != profile_id]
            if self.config.get("active_profile") == profile_id:
                self.config["active_profile"] = (
                    self.config["profiles"][0]["id"] if self.config["profiles"] else None
                )
            save_config(self.config)

    def activate_profile(self, profile_id: str) -> dict[str, Any]:
        with self.lock:
            profile = next(
                (p for p in self.config.get("profiles", []) if p.get("id") == profile_id),
                None,
            )
            if not profile:
                raise ValueError("Server profile was not found")
            self.config["active_profile"] = profile_id
            save_config(self.config)
            return {"profile": _public_profile(profile)}

    # --- helpers -----------------------------------------------------------



    def save_settings(self, incoming: dict[str, Any]) -> dict[str, Any]:
        with self.lock:
            settings = self.config.setdefault("settings", {})
            for key in ("eqEnabled", "eqBands", "volume", "muted", "shuffle", "repeat", "crossfade", "theme"):
                if key in incoming:
                    settings[key] = incoming[key] if key != "theme" or incoming[key] in {"dark", "light", "raspberry-pi"} else "dark"
            save_config(self.config)
            return settings

    def artwork_url(self, cover_id: str, size: int = 300) -> str | None:
        profile = self.active_profile()
        if not profile or not cover_id:
            return None
        client = self.client_for(profile)
        return client.cover_url(cover_id, size=size)


class RequestHandler(BaseHTTPRequestHandler):
    server_version = f"NaviPocket/{__version__}"
    state: AppState

    def log_message(self, format: str, *args: Any) -> None:
        if os.environ.get("NAVI_POCKET_VERBOSE"):
            super().log_message(format, *args)

    # --- response helpers --------------------------------------------------

    def _send(
        self,
        status: int,
        body: bytes = b"",
        content_type: str = "application/octet-stream",
        *,
        headers: dict[str, str] | None = None,
    ) -> None:
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-store")
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if body and self.command != "HEAD":
            self.wfile.write(body)

    def _json(self, data: Any, status: int = 200) -> None:
        self._send(
            status,
            json.dumps(data, separators=(",", ":")).encode("utf-8"),
            "application/json; charset=utf-8",
        )

    def _error(self, message: str, status: int = 400) -> None:
        self._json({"error": message}, status)

    def _redirect(self, url: str, status: int = 302) -> None:
        self.send_response(status)
        self.send_header("Location", url)
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _read_body(self) -> dict[str, Any]:
        return _json_body(self)

    # --- request dispatch --------------------------------------------------

    def do_HEAD(self) -> None:
        self.do_GET()

    def do_GET(self) -> None:
        try:
            parsed = urllib.parse.urlparse(self.path)
            path = parsed.path
            query = urllib.parse.parse_qs(parsed.query)

            if path.startswith("/navi-api/"):
                self._handle_api_get(path, query)
            elif path.startswith("/navi-media/"):
                self._handle_media(path, query)
            else:
                self._serve_static(path)
        except (SubsonicError, ValueError) as exc:
            self._error(str(exc), 400)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        except Exception as exc:  # pragma: no cover - last-resort guard
            try:
                self._error(f"Unexpected error: {exc}", 500)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

    def do_POST(self) -> None:
        try:
            parsed = urllib.parse.urlparse(self.path)
            if not parsed.path.startswith("/navi-api/"):
                self._error("Not found", 404)
                return
            body = self._read_body()
            self._handle_api_post(parsed.path, body)
        except (SubsonicError, ValueError) as exc:
            self._error(str(exc), 400)
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
            pass
        except Exception as exc:  # pragma: no cover
            try:
                self._error(f"Unexpected error: {exc}", 500)
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError):
                pass

    def do_PUT(self) -> None:
        self.do_POST()

    def do_DELETE(self) -> None:
        try:
            parsed = urllib.parse.urlparse(self.path)
            if parsed.path == "/navi-api/profiles":
                body = self._read_body()
                self.server.state.delete_profile(str(body.get("id") or ""))
                self._json({"ok": True, "profiles": self.server.state.profiles()})
            else:
                self._error("Not found", 404)
        except ValueError as exc:
            self._error(str(exc), 400)

    # --- API ---------------------------------------------------------------

    def _handle_api_get(self, path: str, query: dict[str, list[str]]) -> None:
        state = self.server.state
        first = lambda key, default="": (query.get(key) or [default])[0]

        if path == "/navi-api/health":
            self._json({"ok": True, "name": APP_NAME, "version": __version__})
            return

        if path == "/navi-api/bootstrap":
            profile = state.active_profile()
            payload: dict[str, Any] = {
                "name": APP_NAME,
                "version": __version__,
                "profiles": state.profiles(),
                "profile": _public_profile(profile) if profile else None,
                "settings": state.config.get("settings", DEFAULT_CONFIG["settings"]),
            }
            if profile:
                try:
                    client = state.client_for(profile)
                    info = client.ping()
                    payload["serverInfo"] = info
                except SubsonicError as exc:
                    payload["serverError"] = str(exc)
            self._json(payload)
            return

        if path not in {
            "/navi-api/artists", "/navi-api/artist", "/navi-api/album", "/navi-api/album-list",
            "/navi-api/playlists", "/navi-api/playlist", "/navi-api/folders", "/navi-api/indexes",
            "/navi-api/directory", "/navi-api/search", "/navi-api/lyrics", "/navi-api/artist-info",
            "/navi-api/stream-url", "/navi-api/radios", "/navi-api/radio-info",
        }:
            self._error("Not found", 404)
            return

        # Everything below requires an active server.
        client = state.active_client()

        if path == "/navi-api/artists":
            indexes = client.get_artists()
            artists = []
            for index in indexes:
                for artist in _list(index.get("artist")):
                    artists.append(_normalize_artist(artist))
            self._json({"artists": artists})
            return

        if path == "/navi-api/artist":
            raw = client.get_artist(first("id"))
            albums = [_normalize_album(a) for a in _list(raw.get("album"))]
            self._json(
                {
                    "artist": {
                        **_normalize_artist(raw),
                        "albumCount": len(albums),
                        "biography": raw.get("biography") or "",
                        "similarArtist": [
                            _normalize_artist(a) for a in _list(raw.get("similarArtist"))
                        ],
                        "albums": albums,
                    }
                }
            )
            return

        if path == "/navi-api/album":
            raw = client.get_album(first("id"))
            self._json(
                {
                    "album": {
                        **_normalize_album(raw),
                        "songs": [_normalize_song(s) for s in _list(raw.get("song"))],
                    }
                }
            )
            return

        if path == "/navi-api/album-list":
            list_type = first("type", "recent")
            size = max(1, min(int(first("size", "60") or 60), 200))
            offset = max(0, int(first("offset", "0") or 0))
            albums = client.get_album_list(list_type, size=size, offset=offset)
            self._json({"albums": [_normalize_album(a) for a in albums]})
            return

        if path == "/navi-api/playlists":
            playlists = []
            for row in client.get_playlists():
                playlists.append(
                    {
                        "id": str(row.get("id", "")),
                        "name": row.get("name") or "Untitled playlist",
                        "comment": row.get("comment") or "",
                        "owner": row.get("owner") or "",
                        "public": bool(row.get("public")),
                        "songCount": row.get("songCount") or 0,
                        "duration": row.get("duration") or 0,
                        "coverArt": str(row.get("coverArt") or ""),
                        "changed": row.get("changed") or "",
                        "created": row.get("created") or "",
                    }
                )
            self._json({"playlists": playlists})
            return

        if path == "/navi-api/playlist":
            raw = client.get_playlist(first("id"))
            self._json(
                {
                    "playlist": {
                        "id": str(raw.get("id", "")),
                        "name": raw.get("name") or "Untitled playlist",
                        "comment": raw.get("comment") or "",
                        "owner": raw.get("owner") or "",
                        "public": bool(raw.get("public")),
                        "songCount": raw.get("songCount") or 0,
                        "duration": raw.get("duration") or 0,
                        "coverArt": str(raw.get("coverArt") or ""),
                        "songs": [_normalize_song(s) for s in _list(raw.get("entry"))],
                    }
                }
            )
            return

        if path == "/navi-api/folders":
            folders = [
                {
                    "id": str(row.get("id", "")),
                    "name": row.get("name") or "Music",
                }
                for row in client.get_music_folders()
            ]
            self._json({"folders": folders})
            return

        if path == "/navi-api/indexes":
            raw = client.get_indexes(first("musicFolderId") or None)
            indexes = []
            for index in _list(raw.get("index")):
                indexes.append(
                    {
                        "name": index.get("name") or "#",
                        "artists": [
                            _normalize_artist(artist)
                            for artist in _list(index.get("artist"))
                        ],
                    }
                )
            self._json({"indexes": indexes})
            return

        if path == "/navi-api/directory":
            raw = client.get_music_directory(first("id"))
            entries = []
            for row in _list(raw.get("child")):
                if row.get("isDir"):
                    entries.append(
                        {
                            "id": str(row.get("id", "")),
                            "name": row.get("title") or row.get("name") or "Folder",
                            "isDir": True,
                            "coverArt": str(row.get("coverArt") or ""),
                        }
                    )
                else:
                    entries.append({**_normalize_song(row), "isDir": False, "name": row.get("title") or ""})
            self._json(
                {
                    "directory": {
                        "id": str(raw.get("id", "")),
                        "name": raw.get("name") or "Folder",
                        "parent": str(raw.get("parent") or ""),
                        "entries": entries,
                    }
                }
            )
            return

        if path == "/navi-api/search":
            result = client.search3(
                first("q"),
                song_count=max(1, min(int(first("songs", "80") or 80), 500)),
                album_count=max(1, min(int(first("albums", "24") or 24), 100)),
                artist_count=max(1, min(int(first("artists", "12") or 12), 100)),
            )
            # Radio stations are included when the server supports them; a
            # missing/older endpoint should never break normal search.
            radios: list[dict[str, Any]] = []
            query = first("q")
            if query:
                try:
                    radios = [
                        station
                        for station in client.get_radio_stations()
                        if query.casefold() in str(station.get("name") or "").casefold()
                    ]
                except SubsonicError:
                    radios = []
            self._json(
                {
                    "query": query,
                    "artists": [_normalize_artist(a) for a in result["artists"]],
                    "albums": [_normalize_album(a) for a in result["albums"]],
                    "songs": [_normalize_song(s) for s in result["songs"]],
                    "radios": [_normalize_radio(r) for r in radios],
                }
            )
            return

        if path == "/navi-api/radios":
            try:
                stations = [_normalize_radio(row) for row in client.get_radio_stations()]
            except SubsonicError as exc:
                # Older Subsonic servers don't implement radio stations.
                stations = []
                self._json({"radios": [], "error": str(exc)})
                return
            self._json({"radios": stations})
            return

        if path == "/navi-api/radio-info":
            # Station metadata is looked up online.  The station may be passed
            # by id (from Navidrome) or as name/streamUrl/homepageUrl (for a
            # freshly entered station or a station not in the server list).
            radio_id = first("id")
            station: dict[str, Any] = {}
            if radio_id:
                try:
                    for row in client.get_radio_stations():
                        if str(row.get("id") or "") == radio_id:
                            station = _normalize_radio(row)
                            break
                except SubsonicError:
                    station = {}
            name = first("name") or station.get("name", "")
            stream_url = first("streamUrl") or station.get("streamUrl", "")
            homepage_url = first("homepageUrl") or station.get("homepageUrl", "")
            info = state.radio.radio_info(
                {
                    "id": radio_id,
                    "name": name,
                    "streamUrl": stream_url,
                    "homepageUrl": homepage_url,
                    "coverArt": station.get("coverArt", ""),
                }
            )
            # Add live status / now-playing from Icecast when available.  This
            # is what lets the Now Playing page show a track for online radio.
            if stream_url:
                try:
                    ice = probe_icecast_metadata(stream_url)
                    if ice:
                        info.update({key: value for key, value in ice.items() if value not in ("", None)})
                except Exception:
                    pass
            self._json(info)
            return

        if path == "/navi-api/lyrics":
            song_id = first("songId")
            artist = first("artist")
            title = first("title")
            # Fetch server-side lyrics once here (getLyrics + the richer
            # getLyricsBySongId for synced lyrics), then hand them to the
            # external fail-soft lookup.
            server_lyrics: dict[str, Any] = {}
            try:
                server_lyrics = client.get_lyrics(artist, title, song_id=song_id or None) or {}
            except SubsonicError:
                server_lyrics = {}
            data = state.enrich.lyrics(
                artist=artist,
                title=title,
                album=first("album"),
                duration=float(first("duration", "0") or 0),
                song_id=song_id,
                server_lyrics=server_lyrics,
            )
            self._json(data)
            return

        if path == "/navi-api/artist-info":
            artist_id = first("artistId")
            name = first("name")
            server_info: dict[str, Any] = {}
            if artist_id:
                try:
                    server_info = client.get_artist_info_by_id(artist_id)
                except SubsonicError:
                    server_info = {}
            if not server_info and name:
                try:
                    # getArtistInfo2 normally expects an artist ID; the name is a
                    # useful fallback on servers that tolerate it.
                    server_info = client.get_artist_info_by_id(name)
                except SubsonicError:
                    pass
            if not name:
                name = server_info.get("name") or ""
            data = state.enrich.artist(
                name=name, artist_id=artist_id, server_info=server_info
            )
            self._json(data)
            return

        if path == "/navi-api/stream-url":
            profile = state.active_profile()
            if not profile:
                raise ValueError("No server connected")
            max_bit_rate = int(first("maxBitRate", "0") or 0) or None
            raw_flag = first("raw", "") in ("1", "true")
            url = state.client_for(profile).stream_url(
                first("id"), max_bit_rate=max_bit_rate, raw=raw_flag
            )
            self._json({"url": url})
            return

        self._error("Not found", 404)

    def _handle_api_post(self, path: str, body: dict[str, Any]) -> None:
        state = self.server.state
        if path == "/navi-api/open-external":
            url = body.get("url")
            if not isinstance(url, str):
                raise ValueError("A valid Songsterr URL is required")
            parsed = urllib.parse.urlsplit(url)
            try:
                port = parsed.port
            except ValueError as exc:
                raise ValueError("A valid Songsterr URL is required") from exc
            if (
                parsed.scheme != "https"
                or parsed.hostname not in {"songsterr.com", "www.songsterr.com"}
                or parsed.username is not None
                or parsed.password is not None
                or port not in (None, 443)
            ):
                raise ValueError("Only Songsterr HTTPS links can be opened")
            opener = self.server.external_url_opener
            if opener is None:
                if not webbrowser.open(url, new=1):
                    raise RuntimeError("Could not open Songsterr in a browser")
            else:
                opener(url)
            self._json({"ok": True})
            return
        if path == "/navi-api/profiles":
            result = state.add_or_update_profile(body)
            self._json(result)
            return
        if path == "/navi-api/profiles/activate":
            self._json(state.activate_profile(str(body.get("id") or "")))
            return
        if path == "/navi-api/settings":
            self._json({"settings": state.save_settings(body)})
            return
        if path == "/navi-api/close":
            self._json({"ok": True})
            self.server.close_requested.set()
            threading.Thread(target=self.server.shutdown, daemon=True).start()
            return

        if path not in {
            "/navi-api/star", "/navi-api/scrobble", "/navi-api/playlists/create",
            "/navi-api/playlists/update", "/navi-api/playlists/delete", "/navi-api/album-list",
            "/navi-api/radios/create", "/navi-api/radios/update", "/navi-api/radios/delete",
        }:
            self._error("Not found", 404)
            return

        client = state.active_client()
        if path == "/navi-api/star":
            client.set_star(str(body.get("id") or ""), bool(body.get("starred")))
            self._json({"ok": True})
            return
        if path == "/navi-api/scrobble":
            client.scrobble(
                str(body.get("id") or ""),
                submission=bool(body.get("submission", True)),
                time_ms=body.get("time"),
            )
            self._json({"ok": True})
            return
        if path == "/navi-api/playlists/create":
            name = str(body.get("name") or "").strip()
            if not name:
                raise ValueError("Playlist name is required")
            song_ids = [str(song_id) for song_id in body.get("songIds") or []]
            playlist = client.create_playlist(name, song_ids)
            self._json({"playlist": playlist}, 201)
            return
        if path == "/navi-api/playlists/update":
            playlist_id = str(body.get("playlistId") or "")
            if not playlist_id:
                raise ValueError("Playlist ID is required")
            client.update_playlist(
                playlist_id,
                name=body.get("name") if body.get("name") is not None else None,
                add_song_ids=body.get("addSongIds") if body.get("addSongIds") is not None else None,
                remove_song_indexes=body.get("removeSongIndexes") if body.get("removeSongIndexes") is not None else None,
            )
            self._json({"ok": True})
            return
        if path == "/navi-api/playlists/delete":
            client.delete_playlist(str(body.get("id") or ""))
            self._json({"ok": True})
            return
        if path == "/navi-api/album-list":
            # POST alias for convenience.
            albums = client.get_album_list(str(body.get("type") or "recent"), int(body.get("size") or 60))
            self._json({"albums": [_normalize_album(a) for a in albums]})
            return
        if path == "/navi-api/radios/create":
            name = str(body.get("name") or "").strip()
            stream_url = _validated_url(str(body.get("streamUrl") or ""), "station stream")
            homepage_url = ""
            if body.get("homepageUrl"):
                homepage_url = _validated_url(str(body["homepageUrl"]), "station homepage")
            if not name:
                raise ValueError("Station name is required")
            client.create_radio_station(name, stream_url, homepage_url)
            self._json({"radios": [_normalize_radio(row) for row in client.get_radio_stations()]}, 201)
            return
        if path == "/navi-api/radios/update":
            radio_id = str(body.get("id") or "")
            if not radio_id:
                raise ValueError("Station ID is required")
            name = str(body.get("name") or "").strip()
            stream_url = _normalize_url(str(body.get("streamUrl") or ""))
            if not name:
                raise ValueError("Station name is required")
            homepage_url = ""
            if body.get("homepageUrl"):
                homepage_url = _validated_url(str(body["homepageUrl"]), "station homepage")
            client.update_radio_station(radio_id, name, stream_url, homepage_url)
            self._json({"radios": [_normalize_radio(row) for row in client.get_radio_stations()]})
            return
        if path == "/navi-api/radios/delete":
            client.delete_radio_station(str(body.get("id") or ""))
            self._json({"ok": True})
            return

        self._error("Not found", 404)

    # --- media proxying/redirects -----------------------------------------

    def _handle_media(self, path: str, query: dict[str, list[str]]) -> None:
        profile = self.server.state.active_profile()
        if path not in ("/navi-media/stream", "/navi-media/cover", "/navi-media/radio-stream", "/navi-media/radio-image", "/navi-media/proxy-image"):
            self._error("Not found", 404)
            return
        first = lambda key, default="": (query.get(key) or [default])[0]

        # Radio streams are public URLs, and some stations are reachable even
        # when the Navidrome profile is offline.  They do not require a server.
        if path == "/navi-media/radio-stream":
            url = _safe_external_url(first("url"))
            if not url:
                raise ValueError("A valid station stream URL is required")
            # Do not request interleaved ICY blocks on the playback connection:
            # those bytes are not valid MP3/AAC frames for the browser decoder.
            self._proxy_passthrough(url, "audio/*, */*", cache="no-store", allow_private=True)
            return

        if path == "/navi-media/radio-image":
            url = _safe_external_url(first("url"))
            if not url:
                self._error("Image not found", 404)
                return
            self._proxy_passthrough(url, "image/*, */*", cache="private, max-age=3600", allow_private=False)
            return

        if not profile:
            self._error("No server connected", 404)
            return
        client = self.server.state.client_for(profile)

        if path == "/navi-media/stream":
            if not first("id"):
                raise ValueError("Song ID is required")
            url = client.stream_url(
                first("id"),
                max_bit_rate=int(first("maxBitRate", "0") or 0) or None,
                raw=first("raw", "") in ("1", "true"),
            )
            self._proxy_passthrough(url, "audio/*, */*", cache="no-store", allow_private=True)
            return

        if path == "/navi-media/cover":
            size = max(32, min(int(first("size", "300") or 300), 1200))
            url = client.cover_url(first("id"), size=size)
            if not url:
                self._error("Cover not found", 404)
                return
            self._proxy_passthrough(url, "image/*, */*", cache="private, max-age=300")
            return

        if path == "/navi-media/proxy-image":
            url = _safe_external_url(first("url"))
            if not url:
                self._error("Image not found", 404)
                return
            self._proxy_passthrough(url, "image/*, */*", cache="private, max-age=1800")
            return

        self._error("Not found", 404)

    def _proxy_passthrough(
        self,
        url: str,
        accept: str,
        *,
        cache: str = "no-store",
        allow_private: bool = False,
    ) -> None:
        """Relay a media response without buffering whole songs in memory.

        Keeping media same-origin makes Chromium's Web Audio API usable for the
        equalizer, and lets range requests (seeking) reach the server intact.
        """
        request_headers = {
            "User-Agent": f"NaviPocket/{__version__}",
            "Accept": accept,
        }
        range_header = self.headers.get("Range")
        if range_header:
            request_headers["Range"] = range_header
        # Note: no private-address blocking here.  Navi Pocket is a local
        # desktop client whose whole purpose is talking to servers on the Pi,
        # the LAN and the web; album covers and station logos legitimately live
        # on private addresses too.
        request = urllib.request.Request(url, headers=request_headers)
        try:
            upstream = urllib.request.urlopen(request, timeout=30)
        except urllib.error.HTTPError as exc:
            if exc.code in (401, 403):
                self._error("The music server rejected the request", exc.code)
            else:
                self._error(f"Music server returned HTTP {exc.code}", 502)
            return
        except (urllib.error.URLError, TimeoutError, OSError) as exc:
            reason = getattr(exc, "reason", exc)
            self._error(f"Could not reach the station or music server: {reason}", 502)
            return

        with upstream:
            status = upstream.status if 200 <= upstream.status < 300 else 200
            content_type = upstream.headers.get("Content-Type") or ""
            if accept.startswith("image") and not content_type.lower().startswith("image/"):
                self._error("That URL did not return an image", 502)
                return
            self.send_response(status)
            for name in ("Content-Type", "Content-Length", "Content-Range", "Accept-Ranges"):
                value = upstream.headers.get(name)
                if value:
                    self.send_header(name, value)

            self.send_header("Cache-Control", cache)
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("Access-Control-Allow-Origin", "http://127.0.0.1")
            self.end_headers()
            if self.command == "HEAD":
                return
            try:
                while True:
                    # read1 returns what is available rather than waiting for a
                    # full buffer, keeping live radio startup and reconnects snappy.
                    reader = getattr(upstream, "read1", upstream.read)
                    chunk = reader(16 * 1024)
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    self.wfile.flush()
            except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, OSError):
                # The browser aborts range streams when the user seeks or
                # switches stations; radio connections are long-lived by design.
                pass



    # --- static UI ---------------------------------------------------------

    def _serve_static(self, path: str) -> None:
        if path in ("", "/"):
            path = "/index.html"
        relative = urllib.parse.unquote(path).lstrip("/")
        candidate = (STATIC_DIR / relative).resolve()
        try:
            candidate.relative_to(STATIC_DIR.resolve())
        except ValueError:
            self._error("Not found", 404)
            return
        if not candidate.is_file():
            # SPA fallback for client-side routes.
            candidate = STATIC_DIR / "index.html"
            if not candidate.is_file():
                self._error("UI assets are missing", 500)
                return
        content_type = mimetypes.guess_type(candidate.name)[0] or "application/octet-stream"
        if candidate.suffix == ".js":
            content_type = "text/javascript"
        elif candidate.suffix == ".css":
            content_type = "text/css"
        elif candidate.suffix == ".svg":
            content_type = "image/svg+xml"
        elif candidate.suffix in (".webmanifest",):
            content_type = "application/manifest+json"
        elif candidate.suffix == ".html":
            content_type = "text/html; charset=utf-8"

        data = candidate.read_bytes()
        # Hashed/static UI files can be cached lightly; index must revalidate.
        cache = "no-cache" if candidate.name == "index.html" else "public, max-age=3600"
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        if candidate.name == "index.html":
            self.send_header(
                "Content-Security-Policy",
                "default-src 'self'; img-src 'self' data: https:; media-src 'self' http: https:; "
                "style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; "
                "object-src 'none'; base-uri 'self'",
            )
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)


class NaviPocketServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, host: str = "127.0.0.1", port: int = 0):
        self.state = AppState()
        self.close_requested = threading.Event()
        self.external_url_opener: Callable[[str], None] | None = None
        super().__init__((host, port), RequestHandler)

    @property
    def port(self) -> int:
        return int(self.server_address[1])


def create_server(host: str = "127.0.0.1", port: int = 0) -> NaviPocketServer:
    return NaviPocketServer(host, port)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=f"{APP_NAME} local music client")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=0)
    parser.add_argument("--no-browser", action="store_true")
    parser.add_argument("--version", action="version", version=f"{APP_NAME} {__version__}")
    args = parser.parse_args(argv)

    server = create_server(args.host, args.port)
    url = f"http://127.0.0.1:{server.port}/"
    print(f"{APP_NAME} {__version__} listening at {url}", flush=True)
    if not args.no_browser:
        threading.Timer(0.3, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
