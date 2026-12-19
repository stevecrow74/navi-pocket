"""Minimal Subsonic/OpenSubsonic client used by Navi Pocket.

Navidrome implements the Subsonic API.  This module deliberately has no
third-party dependencies so it is easy to ship in a small AppImage on ARM.
"""

from __future__ import annotations

import hashlib
import json
import secrets
import time
import urllib.error
import urllib.parse
import urllib.request
from typing import Any


class SubsonicError(RuntimeError):
    """An error returned by a Subsonic-compatible server."""

    def __init__(self, message: str, code: int | None = None):
        super().__init__(message)
        self.code = code


def _first(value: Any) -> Any:
    """JSON APIs often represent a single child as an object and many as a list."""
    return value[0] if isinstance(value, list) and value else value


def _list(value: Any) -> list[Any]:
    if value is None:
        return []
    return value if isinstance(value, list) else [value]


def _int(value: Any, default: int = 0) -> int:
    try:
        return int(value)
    except (TypeError, ValueError):
        return default


class SubsonicClient:
    """Stateless client for one Subsonic server and one user.

    A fresh random salt and MD5 token are generated for every request.  This is
    required for both modern Subsonic servers and legacy servers that don't
    know about the newer token format.
    """

    def __init__(
        self,
        server: str,
        username: str,
        password: str,
        *,
        timeout: float = 25,
        client_name: str = "NaviPocket",
    ):
        server = (server or "").strip().rstrip("/")
        if not server:
            raise ValueError("Server URL is required")
        if "://" not in server:
            server = "http://" + server
        self.server = server
        self.username = (username or "").strip()
        self.password = password or ""
        self.timeout = timeout
        self.client_name = client_name

    def _url(self, endpoint: str, params: dict[str, Any] | None = None) -> str:
        params = {k: v for k, v in (params or {}).items() if v is not None}
        params.setdefault("u", self.username)
        params.setdefault("v", "1.16.1")
        params.setdefault("c", self.client_name)
        params.setdefault("f", "json")
        if self.password.startswith("enc:"):
            params.setdefault("p", self.password)
        else:
            salt = secrets.token_hex(8)
            token = hashlib.md5((self.password + salt).encode("utf-8")).hexdigest()
            params.setdefault("t", token)
            params.setdefault("s", salt)
        # Subsonic accepts repeated keys (songId=1&songId=2) for list params.
        # urllib.parse.urlencode emits those for a list when doseq=True.
        return f"{self.server}/rest/{endpoint}.view?{urllib.parse.urlencode(params, doseq=True)}"

    def request(
        self, endpoint: str, params: dict[str, Any] | None = None, *, raw: bool = False
    ) -> Any:
        url = self._url(endpoint, params)
        request = urllib.request.Request(
            url,
            headers={
                "User-Agent": f"{self.client_name}/0.1",
                "Accept": "application/json, audio/*, image/*, */*",
            },
        )
        try:
            with urllib.request.urlopen(request, timeout=self.timeout) as response:
                content_type = response.headers.get("Content-Type", "")
                body = response.read()
        except urllib.error.HTTPError as exc:
            detail = exc.reason or "HTTP error"
            raise SubsonicError(f"Server returned HTTP {exc.code}: {detail}", exc.code) from exc
        except urllib.error.URLError as exc:
            raise SubsonicError(f"Could not reach {self.server}: {exc.reason}") from exc
        except TimeoutError as exc:
            raise SubsonicError("The server took too long to respond") from exc

        if raw:
            return body

        try:
            payload = json.loads(body.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise SubsonicError(
                "The server did not return Subsonic JSON. Check the server URL."
            ) from exc

        try:
            envelope = payload["subsonic-response"]
        except (KeyError, TypeError) as exc:
            raise SubsonicError("Unexpected response from the music server") from exc

        if envelope.get("status") == "failed":
            error = envelope.get("error") or {}
            message = error.get("message") or "The music server rejected the request"
            raise SubsonicError(message, error.get("code"))
        return envelope

    # --- connection and core entities ---------------------------------------

    def ping(self) -> dict[str, Any]:
        return self.request("ping").get("serverInfo") or {}

    def search3(
        self,
        query: str = "",
        *,
        song_count: int = 200,
        album_count: int = 30,
        artist_count: int = 20,
    ) -> dict[str, list[dict[str, Any]]]:
        result = self.request(
            "search3",
            {
                "query": query,
                "songCount": song_count,
                "albumCount": album_count,
                "artistCount": artist_count,
            },
        ).get("searchResult3", {})
        return {
            "artists": _list(result.get("artist")),
            "albums": _list(result.get("album")),
            "songs": _list(result.get("song")),
        }

    def get_artists(self) -> list[dict[str, Any]]:
        indexes = self.request("getArtists").get("artists") or {}
        return _list(indexes.get("index"))

    def get_artist(self, artist_id: str) -> dict[str, Any]:
        return self.request("getArtist", {"id": artist_id}).get("artist") or {}

    def get_album(self, album_id: str) -> dict[str, Any]:
        return self.request("getAlbum", {"id": album_id}).get("album") or {}

    def get_album_list(self, list_type: str, size: int = 50, offset: int = 0) -> list[dict[str, Any]]:
        result = self.request(
            "getAlbumList2", {"type": list_type, "size": size, "offset": offset}
        ).get("albumList2") or {}
        return _list(result.get("album"))

    def get_playlists(self) -> list[dict[str, Any]]:
        result = self.request("getPlaylists").get("playlists") or {}
        return _list(result.get("playlist"))

    def get_playlist(self, playlist_id: str) -> dict[str, Any]:
        return self.request("getPlaylist", {"id": playlist_id}).get("playlist") or {}

    def get_music_folders(self) -> list[dict[str, Any]]:
        return _list(self.request("getMusicFolders").get("musicFolders", {}).get("musicFolder"))

    def get_radio_stations(self) -> list[dict[str, Any]]:
        """Return Navidrome/OpenSubsonic internet radio stations."""
        result = self.request("getInternetRadioStations").get("internetRadioStations") or {}
        return _list(result.get("internetRadioStation"))

    def create_radio_station(
        self, name: str, stream_url: str, homepage_url: str = ""
    ) -> None:
        self.request(
            "createInternetRadioStation",
            {"name": name, "streamUrl": stream_url, "homepageUrl": homepage_url},
        )

    def update_radio_station(
        self,
        radio_id: str,
        name: str,
        stream_url: str,
        homepage_url: str = "",
    ) -> None:
        self.request(
            "updateInternetRadioStation",
            {
                "id": radio_id,
                "name": name,
                "streamUrl": stream_url,
                "homepageUrl": homepage_url,
            },
        )

    def delete_radio_station(self, radio_id: str) -> None:
        self.request("deleteInternetRadioStation", {"id": radio_id})

    def get_indexes(self, music_folder_id: str | None = None) -> dict[str, Any]:
        return self.request("getIndexes", {"musicFolderId": music_folder_id}).get("indexes") or {}

    def get_music_directory(self, directory_id: str) -> dict[str, Any]:
        return self.request("getMusicDirectory", {"id": directory_id}).get("directory") or {}

    def get_lyrics(
        self, artist: str, title: str, *, song_id: str | None = None
    ) -> dict[str, Any]:
        result = self.request(
            "getLyrics", {"artist": artist, "title": title}
        ).get("lyrics")
        if result:
            return result
        # OpenSubsonic servers including Navidrome also expose getLyricsBySongId.
        if song_id:
            try:
                rich = self.request("getLyricsBySongId", {"id": song_id}).get("lyricsList")
                items = _list((rich or {}).get("structuredLyrics"))
                if items:
                    first = items[0]
                    lines = _list(first.get("line"))
                    text = "\n".join(_first(line).get("value", "") for line in lines)
                    return {"value": text, **first}
            except SubsonicError:
                pass
        return {}

    def get_artist_info(self, artist_name: str) -> dict[str, Any]:
        return self.request("getArtistInfo2", {"id": artist_name}).get("artistInfo2") or {}

    def get_artist_info_by_id(self, artist_id: str) -> dict[str, Any]:
        # id is the canonical argument on newer servers; the old API called
        # the field artistId.  Sending just id works on Navidrome/OpenSubsonic.
        return self.request("getArtistInfo2", {"id": artist_id}).get("artistInfo2") or {}

    def get_similar_songs(self, artist: str, count: int = 20) -> list[dict[str, Any]]:
        result = self.request("getSimilarSongs2", {"id": artist, "count": count}).get("similarSongs2") or {}
        return _list(result.get("song"))

    # --- user state ---------------------------------------------------------

    def scrobble(self, song_id: str, submission: bool = True, time_ms: int | None = None) -> None:
        self.request(
            "scrobble",
            {"id": song_id, "submission": "true" if submission else "false", "time": time_ms},
        )

    def set_star(self, song_id: str, starred: bool) -> None:
        self.request("star" if starred else "unstar", {"id": song_id})

    def create_playlist(self, name: str, song_ids: list[str]) -> dict[str, Any]:
        result = self.request("createPlaylist", {"name": name, "songId": song_ids}).get(
            "playlist"
        )
        return result or {"name": name, "entry": []}

    def update_playlist(
        self,
        playlist_id: str,
        *,
        name: str | None = None,
        add_song_ids: list[str] | None = None,
        remove_song_indexes: list[int] | None = None,
    ) -> None:
        params: dict[str, Any] = {"playlistId": playlist_id}
        if name is not None:
            params["name"] = name
        if add_song_ids is not None:
            params["songIdToAdd"] = add_song_ids
        if remove_song_indexes is not None:
            params["songIndexToRemove"] = remove_song_indexes
        self.request("updatePlaylist", params)

    def delete_playlist(self, playlist_id: str) -> None:
        self.request("deletePlaylist", {"id": playlist_id})

    # --- transparent URL endpoints -----------------------------------------

    def stream_url(self, song_id: str, *, max_bit_rate: int | None = None, raw: bool = False) -> str:
        params: dict[str, Any] = {"id": song_id}
        if max_bit_rate:
            params["maxBitRate"] = max_bit_rate
        if raw:
            params["format"] = "raw"
        return self._url("stream", params)

    def cover_url(self, cover_id: str | None, size: int = 300) -> str | None:
        if not cover_id:
            return None
        return self._url("getCoverArt", {"id": cover_id, "size": size})

    def json_safe_url(self, endpoint: str, params: dict[str, Any]) -> str:
        """Return an authenticated URL for a browser <img>/<audio> request."""
        return self._url(endpoint, params)
