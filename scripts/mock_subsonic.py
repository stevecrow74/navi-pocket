#!/usr/bin/env python3
"""A small fake Subsonic server for development and end-to-end tests.

Run standalone with:
    python3 scripts/mock_subsonic.py --port 4533 --user demo --password demo
Then connect Navi Pocket to http://127.0.0.1:4533 with demo/demo.
"""

from __future__ import annotations

import argparse
import json
import struct
import urllib.parse
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any


def make_tone_wav(seconds: float = 0.6, rate: int = 8000) -> bytes:
    """Generate a quiet sine wave as a tiny valid WAV (16-bit mono)."""
    import math

    samples = int(seconds * rate)
    frames = bytearray()
    for i in range(samples):
        value = int(4000 * math.sin(2 * math.pi * 330 * (i / rate)))
        frames += struct.pack("<h", value)
    data_size = len(frames)
    header = b"RIFF" + struct.pack("<I", 36 + data_size) + b"WAVE"
    header += b"fmt " + struct.pack("<IHHIIHH", 16, 1, 1, rate, rate * 2, 2, 16)
    header += b"data" + struct.pack("<I", data_size)
    return header + bytes(frames)


def make_png(color: tuple[int, int, int]) -> bytes:
    """Create a small uncompressed PNG without Pillow."""
    import zlib

    width = height = 32
    row = b"\x00" + bytes(color) * width
    raw = row * height

    def chunk(kind: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data))
            + kind
            + data
            + struct.pack(">I", zlib.crc32(kind + data) & 0xFFFFFFFF)
        )

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw))
        + chunk(b"IEND", b"")
    )


ALBUMS = [
    {"id": "al-1000", "name": "Midnight Oil", "artist": "The Ember Quartet", "artistId": "ar-1", "year": 2024, "genre": "Rock", "coverArt": "al-1000", "songCount": 3, "duration": 1860, "created": "2026-12-01T10:00:00Z"},
    {"id": "al-2000", "name": "Low Tide", "artist": "Mara Voss", "artistId": "ar-2", "year": 2023, "genre": "Folk", "coverArt": "al-2000", "songCount": 2, "duration": 1300, "created": "2026-11-20T10:00:00Z"},
    {"id": "al-3000", "name": "Pulse Theory", "artist": "Kestrel", "artistId": "ar-3", "year": 2025, "genre": "Electronic", "coverArt": "al-3000", "songCount": 2, "duration": 1500, "created": "2026-10-05T10:00:00Z"},
    {"id": "al-4000", "name": "Slow Burn", "artist": "The Ember Quartet", "artistId": "ar-1", "year": 2021, "genre": "Rock", "coverArt": "al-4000", "songCount": 1, "duration": 540, "created": "2025-01-01T10:00:00Z"},
]
ALBUM_BY_ID = {album["id"]: album for album in ALBUMS}
ARTISTS = [
    {"id": "ar-1", "name": "The Ember Quartet", "coverArt": "ar-1", "albumCount": 2},
    {"id": "ar-2", "name": "Mara Voss", "coverArt": "ar-2", "albumCount": 1},
    {"id": "ar-3", "name": "Kestrel", "coverArt": "ar-3", "albumCount": 1},
]
ALBUM_ARTIST = {artist["id"]: artist for artist in ARTISTS}


def build_songs() -> list[dict[str, Any]]:
    rows = [
        ("s-101", "al-1000", "First Light", 1, 420, "ar-1", "The Ember Quartet"),
        ("s-102", "al-1000", "Signal Fire", 2, 510, "ar-1", "The Ember Quartet"),
        ("s-103", "al-1000", "Afterglow", 3, 930, "ar-1", "The Ember Quartet"),
        ("s-201", "al-2000", "Low Tide", 1, 550, "ar-2", "Mara Voss"),
    ]
    songs = []
    for song_id, album_id, title, track, duration, artist_id, artist in rows:
        album = ALBUM_BY_ID[album_id]
        songs.append(
            {
                "id": song_id, "title": title, "album": album["name"], "albumId": album_id,
                "artist": artist, "artistId": artist_id, "track": track, "duration": duration,
                "coverArt": album["coverArt"], "year": album["year"], "genre": album["genre"],
                "suffix": "wav", "contentType": "audio/wav", "bitRate": 128, "playCount": 3,
                "path": f"Artists/{artist}/Albums/{album['name']}/{track:02d} - {title}.wav",
                "isDir": False, "starred": song_id == "s-102",
            }
        )
    for song_id, album_id, title, track, duration in [
        ("s-301", "al-3000", "Pulse Theory", 1, 720),
        ("s-302", "al-3000", "Orbit", 2, 780),
    ]:
        album = ALBUM_BY_ID[album_id]
        songs.append(
            {
                "id": song_id, "title": title, "album": album["name"], "albumId": album_id,
                "artist": album["artist"], "artistId": album["artistId"], "track": track,
                "duration": duration, "coverArt": album["coverArt"], "year": album["year"],
                "genre": album["genre"], "suffix": "wav", "contentType": "audio/wav",
                "bitRate": 128, "path": f"Artists/{album['artist']}/Albums/{album['name']}/{track:02d} - {title}.wav",
                "isDir": False,
            }
        )
    album = ALBUM_BY_ID["al-4000"]
    songs.append(
        {
            "id": "s-401", "title": "Slow Burn", "album": album["name"], "albumId": "al-4000",
            "artist": album["artist"], "artistId": "ar-1", "track": 1, "duration": 540,
            "coverArt": album["coverArt"], "year": album["year"], "genre": album["genre"],
            "suffix": "wav", "contentType": "audio/wav", "path": "Artists/The Ember Quartet/Albums/Slow Burn/01 - Slow Burn.wav",
            "isDir": False,
        }
    )
    return songs


class MockState:
    def __init__(self, username: str = "demo", password: str = "demo"):
        self.username = username
        self.password = password
        self.songs = build_songs()
        self.playlists: list[dict[str, Any]] = [
            {"id": "pl-1", "name": "Road Trip", "comment": "Windows down.", "public": True, "owner": username, "songCount": 2, "duration": 930, "coverArt": "al-2000", "changed": "2026-12-01T10:00:00Z", "entry": ["s-201", "s-101"]},
            {"id": "pl-2", "name": "Empty Mix", "comment": "", "public": False, "owner": username, "songCount": 0, "duration": 0, "changed": "2026-12-02T10:00:00Z", "entry": []},
        ]
        self.wav = make_tone_wav()
        self.covers = {album["id"]: make_png(color) for album, color in zip(ALBUMS, [(204, 99, 70), (70, 130, 150), (110, 80, 170), (170, 122, 60)])}
        self.scrobbles: list[str] = []
        self.stars: dict[str, bool] = {}
        self.folders = [
            {"id": "mf-1", "name": "Music"},
            {"id": "mf-2", "name": "Podcasts"},
        ]
        # Navidrome stores internet radio stations via the OpenSubsonic
        # getInternetRadioStations family of endpoints.
        self.radios: list[dict[str, Any]] = [
            {"id": "radio-1", "name": "1.FM - Absolute Radio", "streamUrl": "http://127.0.0.1:4533/rest/stream.view?id=radio&u=demo&p=demo&v=1.16.1&c=mock&f=json", "homepageUrl": "https://example.com/radio-one", "coverArt": "radio-1"},
            {"id": "radio-2", "name": "Local Test FM", "streamUrl": "http://127.0.0.1:4533/rest/stream.view?id=radio&u=demo&p=demo&v=1.16.1&c=mock&f=json", "homepageUrl": "", "coverArt": ""},
        ]

    def song(self, song_id: str) -> dict[str, Any] | None:
        return next((song for song in self.songs if song["id"] == song_id), None)

    def playlist(self, playlist_id: str) -> dict[str, Any] | None:
        return next((playlist for playlist in self.playlists if playlist["id"] == playlist_id), None)

    def playlist_json(self, playlist: dict[str, Any], include_entries: bool = False) -> dict[str, Any]:
        result = {key: value for key, value in playlist.items() if key != "entry"}
        result["songCount"] = len(playlist["entry"])
        result["duration"] = sum((self.song(song_id) or {}).get("duration", 0) for song_id in playlist["entry"])
        if include_entries:
            result["entry"] = [self.with_star(self.song(song_id) or {}) for song_id in playlist["entry"]]
        return result

    def with_star(self, song: dict[str, Any]) -> dict[str, Any]:
        result = dict(song)
        result["starred"] = result["id"] in self.stars
        return result


class SubsonicHandler(BaseHTTPRequestHandler):
    server_version = "MockSubsonic/1.0"
    state: MockState

    def log_message(self, fmt: str, *args: Any) -> None:
        if getattr(self.server, "verbose", False):
            super().log_message(fmt, *args)

    def _json(self, status: int, payload: Any) -> None:
        data = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)

    def _failed(self, code: int, message: str) -> None:
        self._json(200, {"subsonic-response": {"status": "failed", "version": "1.16.1", "error": {"code": code, "message": message}}})

    def _ok(self, body: dict[str, Any]) -> None:
        self._json(200, {"subsonic-response": {"status": "ok", "version": "1.16.1", **body}})

    def _query(self) -> dict[str, list[str]]:
        parsed = urllib.parse.urlparse(self.path)
        return urllib.parse.parse_qs(parsed.query, keep_blank_values=True)

    def do_HEAD(self) -> None:
        self.do_GET()

    def do_GET(self) -> None:
        parsed = urllib.parse.urlparse(self.path)
        path = parsed.path
        query = self._query()
        if path.startswith("/rest/"):
            self._handle_rest(path, query)
            return
        self._json(404, {"error": "not found"})

    def _auth(self, query: dict[str, list[str]]) -> bool:
        first = lambda key: (query.get(key) or [""])[0]
        if first("u") != self.server.state.username:
            return False
        if first("p"):
            return first("p") == self.server.state.password
        salt, token = first("s"), first("t")
        import hashlib
        return bool(salt and token) and hashlib.md5((self.server.state.password + salt).encode()).hexdigest() == token

    def _handle_rest(self, path: str, query: dict[str, list[str]]) -> None:
        if not self._auth(query):
            self._failed(40, "Wrong username or password")
            return
        endpoint = path[len("/rest/"):].split(".", 1)[0]
        first = lambda key, default=None: (query.get(key) or [default])[0]
        state = self.server.state

        if endpoint == "ping":
            self._ok({"serverInfo": {"friendlyName": "Mock Navidrome", "version": "0.57.0 (mock)", "apiVersion": "1.16.1"}})
            return

        if endpoint == "getArtists":
            indexes = {}
            for artist in ARTISTS:
                letter = artist["name"][0].upper()
                indexes.setdefault(letter, []).append(artist)
            self._ok({"artists": {"ignoredArticles": "The", "index": [{"name": letter, "artist": rows} for letter, rows in sorted(indexes.items())]}})
            return

        if endpoint == "getArtist":
            artist = ALBUM_ARTIST.get(first("id") or "")
            if not artist:
                self._failed(70, "Artist not found")
                return
            albums = [{**album, "songCount": sum(1 for song in state.songs if song["albumId"] == album["id"])} for album in ALBUMS if album["artistId"] == artist["id"]]
            self._ok({"artist": {**artist, "album": albums}})
            return

        if endpoint == "getAlbum":
            album = ALBUM_BY_ID.get(first("id") or "")
            if not album:
                self._failed(70, "Album not found")
                return
            songs = [state.with_star(song) for song in state.songs if song["albumId"] == album["id"]]
            self._ok({"album": {**album, "song": songs}})
            return

        if endpoint in ("getAlbumList2", "getAlbumList"):
            list_type = first("type", "alphabeticalByName")
            size = int(first("size", "10") or 10)
            offset = int(first("offset", "0") or 0)
            albums = list(ALBUMS)
            if list_type == "newest":
                albums.sort(key=lambda a: a.get("created", ""), reverse=True)
            elif list_type == "alphabeticalByName":
                albums.sort(key=lambda a: a["name"].lower())
            elif list_type == "starred":
                albums = []
            elif list_type == "random":
                import random
                random.shuffle(albums)
            key = "albumList2" if endpoint == "getAlbumList2" else "albumList"
            self._ok({key: {"album": albums[offset: offset + size]}})
            return

        if endpoint == "getInternetRadioStations":
            self._ok({"internetRadioStations": {"internetRadioStation": state.radios}})
            return

        if endpoint == "createInternetRadioStation":
            name = first("name") or ""
            stream_url = first("streamUrl") or ""
            if not name or not stream_url:
                self._failed(10, "Station name and stream URL are required")
                return
            station = {
                "id": "radio-" + uuid.uuid4().hex[:8],
                "name": name,
                "streamUrl": stream_url,
                "homepageUrl": first("homepageUrl") or "",
                "coverArt": "",
            }
            state.radios.append(station)
            self._ok({})
            return

        if endpoint == "updateInternetRadioStation":
            radio_id = first("id") or ""
            station = next((row for row in state.radios if row["id"] == radio_id), None)
            if not station:
                self._failed(70, "Radio station not found")
                return
            if first("name"):
                station["name"] = first("name")
            if first("streamUrl"):
                station["streamUrl"] = first("streamUrl")
            if first("homepageUrl") is not None:
                station["homepageUrl"] = first("homepageUrl") or ""
            self._ok({})
            return

        if endpoint == "deleteInternetRadioStation":
            radio_id = first("id") or ""
            state.radios = [row for row in state.radios if row["id"] != radio_id]
            self._ok({})
            return

        if endpoint == "getSimilarSongs2":
            self._ok({"similarSongs2": {"song": [state.with_star(song) for song in state.songs[:2]]}})
            return

        if endpoint == "getPlaylists":
            self._ok({"playlists": {"playlist": [state.playlist_json(row) for row in state.playlists]}})
            return

        if endpoint == "getPlaylist":
            playlist = state.playlist(first("id") or "")
            if not playlist:
                self._failed(70, "Playlist not found")
                return
            self._ok({"playlist": state.playlist_json(playlist, include_entries=True)})
            return

        if endpoint == "createPlaylist":
            name = first("name") or "Playlist"
            song_ids = [song_id for song_id in query.get("songId", []) if state.song(song_id)]
            playlist = {"id": "pl-" + uuid.uuid4().hex[:8], "name": name, "comment": "", "public": False, "owner": state.username, "changed": "2026-12-19T10:00:00Z", "entry": song_ids}
            state.playlists.append(playlist)
            self._ok({"playlist": state.playlist_json(playlist, include_entries=True)})
            return

        if endpoint == "updatePlaylist":
            playlist = state.playlist(first("playlistId") or "")
            if not playlist:
                self._failed(70, "Playlist not found")
                return
            if first("name"):
                playlist["name"] = first("name")
            for song_id in query.get("songIdToAdd", []):
                if state.song(song_id):
                    playlist["entry"].append(song_id)
            indexes = sorted({int(index) for index in query.get("songIndexToRemove", []) if str(index).isdigit()}, reverse=True)
            for index in indexes:
                if 0 <= index < len(playlist["entry"]):
                    playlist["entry"].pop(index)
            self._ok({})
            return

        if endpoint == "deletePlaylist":
            playlist_id = first("id") or ""
            state.playlists = [row for row in state.playlists if row["id"] != playlist_id]
            self._ok({})
            return

        if endpoint == "getMusicFolders":
            self._ok({"musicFolders": {"musicFolder": state.folders}})
            return

        if endpoint == "getIndexes":
            if first("musicFolderId") == "mf-2":
                self._ok({"indexes": {"lastModified": 1, "index": [{"name": "P", "artist": [{"id": "pd-1", "name": "Podcast Folder"}]}]}})
                return
            self._ok({"indexes": {"lastModified": 1, "index": [{"name": "A", "artist": [{"id": "dir-a", "name": "Artists"}]}]}})
            return

        if endpoint == "getMusicDirectory":
            directory_id = first("id") or ""
            if directory_id in [folder["id"] for folder in state.folders]:
                folder = next(row for row in state.folders if row["id"] == directory_id)
                self._ok({"directory": {"id": directory_id, "name": folder["name"], "parent": "0", "child": [{"id": "mf-child-" + directory_id, "title": "Artists", "isDir": True}] if directory_id == "mf-1" else [{"id": "pd-1", "title": "Podcast Folder", "isDir": True}]}})
                return
            if directory_id.startswith("mf-child-"):
                music_folder_id = directory_id.removeprefix("mf-child-")
                self._ok({"directory": {"id": directory_id, "name": "Artists", "parent": music_folder_id, "child": [{"id": "dir-a", "title": "Artists", "isDir": True}]}})
                return
            if directory_id == "pd-1":
                self._ok({"directory": {"id": "pd-1", "name": "Podcast Folder", "parent": "mf-2", "child": [{"id": "s-201", "title": "Low Tide", "isDir": False, "artist": "Mara Voss", "duration": 550, "track": 1, "suffix": "wav"}]}})
                return
            if directory_id == "dir-a":
                self._ok({"directory": {"id": "dir-a", "name": "Artists", "child": [{"id": "dir-ember", "title": "The Ember Quartet", "isDir": True}, {"id": "dir-mara", "title": "Mara Voss", "isDir": True}, {"id": "dir-kestrel", "title": "Kestrel", "isDir": True}]}})
                return
            if directory_id == "dir-ember":
                self._ok({"directory": {"id": "dir-ember", "name": "The Ember Quartet", "parent": "dir-a", "child": [{"id": "dir-ember-mid", "title": "Midnight Oil", "isDir": True}, {"id": "dir-ember-slow", "title": "Slow Burn", "isDir": True}]}})
                return
            if directory_id == "dir-ember-mid":
                songs = [state.with_star(song) for song in state.songs if song["albumId"] == "al-1000"]
                self._ok({"directory": {"id": directory_id, "name": "Midnight Oil", "parent": "dir-ember", "child": songs}})
                return
            if directory_id == "dir-ember-slow":
                songs = [state.with_star(song) for song in state.songs if song["albumId"] == "al-4000"]
                self._ok({"directory": {"id": directory_id, "name": "Slow Burn", "parent": "dir-ember", "child": songs}})
                return
            if directory_id == "dir-mara":
                songs = [state.with_star(song) for song in state.songs if song["albumId"] == "al-2000"]
                self._ok({"directory": {"id": directory_id, "name": "Mara Voss", "parent": "dir-a", "child": songs}})
                return
            if directory_id == "dir-kestrel":
                songs = [state.with_star(song) for song in state.songs if song["albumId"] == "al-3000"]
                self._ok({"directory": {"id": directory_id, "name": "Kestrel", "parent": "dir-a", "child": songs}})
                return
            self._failed(70, "Directory not found")
            return

        if endpoint in ("search2", "search3"):
            text = (first("query") or "").casefold()
            song_count = int(first("songCount", "20") or 20)
            album_count = int(first("albumCount", "20") or 20)
            artist_count = int(first("artistCount", "20") or 20)
            songs = [state.with_star(song) for song in state.songs if text in song["title"].casefold() or text in song["artist"].casefold() or text in song["album"].casefold()]
            albums = [album for album in ALBUMS if text in album["name"].casefold() or text in album["artist"].casefold()]
            artists = [artist for artist in ARTISTS if text in artist["name"].casefold()]
            key = "searchResult3" if endpoint == "search3" else "searchResult2"
            self._ok({key: {"song": songs[:song_count], "album": albums[:album_count], "artist": artists[:artist_count]}})
            return

        if endpoint == "getLyrics":
            if (first("artist") or "").startswith("The Ember"):
                self._ok({"lyrics": {"artist": first("artist"), "title": first("title"), "value": "Server lyric line one\nServer lyric line two"}})
            else:
                self._ok({})
            return

        if endpoint == "getLyricsBySongId":
            self._ok({"lyricsList": {"structuredLyrics": [{"lang": "en", "synced": False, "line": [{"start": 0, "value": "Structured lyric"}]}]}})
            return

        if endpoint == "getArtistInfo2":
            lookup = first("id") or ""
            if lookup == "ar-1" or "Ember" in lookup:
                self._ok({"artistInfo2": {"biography": "<p>A fictional four-piece from the north coast.</p>", "similarArtist": [{"id": "ar-2", "name": "Mara Voss"}, {"id": "ar-3", "name": "Kestrel"}], "smallImageUrl": "/rest/getCoverArt.view?id=ar-1&size=100&u=demo&t=demo&s=demo", "mediumImageUrl": "", "largeImageUrl": ""}})
            else:
                self._ok({"artistInfo2": {}})
            return

        if endpoint == "scrobble":
            state.scrobbles.append(f"{first('id')}|{first('submission', 'true')}")
            self._ok({})
            return

        if endpoint in ("star", "unstar"):
            song_id = first("id") or ""
            state.stars[song_id] = endpoint == "star"
            self._ok({})
            return

        if endpoint == "getCoverArt":
            cover_id = first("id") or ""
            if cover_id.startswith("radio-"):
                self._serve_bytes(200, make_png((190, 80, 90)), "image/png", "no-store")
                return
            base = cover_id.split("-", 1)[-1]
            for album in ALBUMS:
                if album["id"] == cover_id or album["artistId"] == cover_id:
                    # Use a deterministic album for an artist cover.
                    data = state.covers.get(album["id"], make_png((100, 100, 100)))
                    break
            else:
                data = make_png((90, 100, 120)) if cover_id else b""
            self._serve_bytes(200, data, "image/png", "no-store")
            return

        if endpoint == "stream":
            if first("id") == "radio":
                self._serve_bytes(200, state.wav, "audio/wav", "no-cache", supports_range=True)
                return
            if not state.song(first("id") or ""):
                self._failed(70, "Song not found")
                return
            self._serve_bytes(200, state.wav, "audio/wav", "no-cache", supports_range=True)
            return

        self._failed(0, f"Unsupported endpoint: {endpoint}")

    def _serve_bytes(self, status: int, data: bytes, content_type: str, cache: str, supports_range: bool = False) -> None:
        start, end = 0, len(data) - 1
        range_header = self.headers.get("Range")
        if supports_range and range_header and range_header.startswith("bytes="):
            try:
                first_range = range_header.split("=", 1)[1].split(",", 1)[0]
                start_text, end_text = first_range.split("-", 1)
                if start_text:
                    start = int(start_text)
                    end = int(end_text) if end_text else len(data) - 1
                elif end_text:
                    start = max(0, len(data) - int(end_text))
                if start > end or start >= len(data):
                    raise ValueError("unsatisfiable")
                end = min(end, len(data) - 1)
                chunk = data[start: end + 1]
                self.send_response(206)
                self.send_header("Content-Range", f"bytes {start}-{end}/{len(data)}")
                self.send_header("Content-Length", str(len(chunk)))
                self.send_header("Content-Type", content_type)
                self.send_header("Accept-Ranges", "bytes")
                self.send_header("Cache-Control", cache)
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(chunk)
                return
            except (ValueError, IndexError):
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{len(data)}")
                self.end_headers()
                return
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", cache)
        if supports_range:
            self.send_header("Accept-Ranges", "bytes")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(data)


class MockSubsonicServer(ThreadingHTTPServer):
    daemon_threads = True
    allow_reuse_address = True

    def __init__(self, host: str = "127.0.0.1", port: int = 0, username: str = "demo", password: str = "demo", verbose: bool = False):
        self.state = MockState(username, password)
        self.verbose = verbose
        super().__init__((host, port), SubsonicHandler)

    @property
    def port(self) -> int:
        return int(self.server_address[1])


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=4533)
    parser.add_argument("--user", default="demo")
    parser.add_argument("--password", default="demo")
    parser.add_argument("--verbose", action="store_true")
    args = parser.parse_args()
    server = MockSubsonicServer(args.host, args.port, args.user, args.password, args.verbose)
    print(f"Mock Navidrome at http://{args.host}:{server.port} · user={args.user} · password={args.password}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
