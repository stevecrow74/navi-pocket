"""External metadata helpers: lyrics and band information.

Lyrics are looked up first in Navidrome's own API, then from LRCLIB (a free,
open lyrics database with synced lyrics).  Artist information is enriched from
Deezer and TheAudioDB, both optional and fail-soft: a metadata outage should
never stop music playback.
"""

from __future__ import annotations

import json
import re
import html
import time
import urllib.error
import urllib.parse
import urllib.request
import socket
from typing import Any
from urllib.parse import quote, urljoin, urlparse


USER_AGENT = "NaviPocket/0.1 (desktop Navidrome client)"


def _get_json(url: str, *, headers: dict[str, str] | None = None, timeout: float = 8) -> Any:
    request = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/json",
            **(headers or {}),
        },
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.load(response)


def _clean(value: str | None) -> str:
    return re.sub(r"\s+", " ", value or "").strip()


def _strip_title(title: str) -> str:
    """Remove common remaster/version suffixes to improve lyrics matching."""
    title = re.sub(r"\s*[\[(](?:feat\.?|ft\.?|featuring)\s+[^)\]]*[\])]\s*", " ", title, flags=re.I)
    title = re.sub(
        r"\s*[\[(](?:remaster(?:ed)?|live|acoustic|radio edit|mono|stereo)[^)\]]*[\])]\s*",
        " ",
        title,
        flags=re.I,
    )
    return _clean(title)


def _parse_synced(lyrics: str) -> list[dict[str, Any]]:
    """Parse LRC timestamps into [{time: seconds, text: line}]."""
    result: list[dict[str, Any]] = []
    for raw in (lyrics or "").splitlines():
        stamps = re.findall(r"\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]", raw)
        if not stamps:
            continue
        text = re.sub(r"\[[^\]]+\]", "", raw).strip()
        if not text:
            continue
        for minutes, seconds, fraction in stamps:
            frac = fraction or "0"
            # LRC fractions are hundredths (sometimes thousandths).
            value = int(minutes) * 60 + int(seconds) + int(frac) / (10 ** len(frac))
            result.append({"time": round(value, 3), "text": text})
    result.sort(key=lambda row: row["time"])
    return result


def _translate_synced(value: str | list[dict[str, Any]] | None) -> list[dict[str, Any]]:
    if not value:
        return []
    if isinstance(value, list):
        rows: list[dict[str, Any]] = []
        for item in value:
            if not isinstance(item, dict):
                continue
            text = item.get("text") or item.get("value") or ""
            if text.strip():
                rows.append({"time": item.get("time", item.get("start", 0)), "text": text.strip()})
        if rows:
            return sorted(rows, key=lambda row: float(row.get("time") or 0))
    return _parse_synced(str(value))


def _format_duration(seconds: Any) -> str:
    try:
        seconds = int(float(seconds))
    except (TypeError, ValueError):
        return ""
    if seconds <= 0:
        return ""
    minutes, secs = divmod(seconds, 60)
    hours, minutes = divmod(minutes, 60)
    return f"{hours}h {minutes}m" if hours else f"{minutes}m {secs:02d}s"


class Enrichment:
    """Fetch lyrics and artist bios with an in-memory cache."""

    def __init__(self, *, timeout: float = 8):
        self.timeout = timeout
        self._cache: dict[str, tuple[float, Any]] = {}

    def _cached(self, key: str, ttl: int, loader):
        now = time.time()
        cached = self._cache.get(key)
        if cached and now - cached[0] < ttl:
            return cached[1]
        value = loader()
        if value:
            self._cache[key] = (now, value)
        return value

    def lyrics(
        self,
        *,
        artist: str,
        title: str,
        album: str = "",
        duration: float = 0,
        song_id: str = "",
        server_lyrics: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        artist, title = _clean(artist), _clean(title)
        key = f"lyrics:{artist.lower()}:{title.lower()}:{int(duration or 0)}:{song_id}"
        if not artist and not title:
            return {"lines": [], "plain": "", "source": None}

        def load() -> dict[str, Any]:
            # 1) Lyrics supplied by the active music server (embedded files,
            # local .lrc files, and OpenSubsonic synced lyric records).
            if server_lyrics and server_lyrics.get("value"):
                plain = str(server_lyrics["value"])
                synced = _translate_synced(
                    server_lyrics.get("syncedLyrics") or _parse_synced(plain)
                )
                return {
                    "lines": synced
                    or [{"time": None, "text": line} for line in plain.splitlines() if line.strip()],
                    "plain": plain,
                    "source": "Navidrome",
                    "synced": bool(synced and synced[0].get("time") is not None),
                }

            # 2) LRCLIB exact match, then looser search.  It is free and keyless.
            queries: list[tuple[str, dict[str, Any]]] = []
            if artist and title and duration:
                queries.append(
                    (
                        "/api/get",
                        {
                            "artist_name": artist,
                            "track_name": title,
                            "album_name": album,
                            "duration": int(round(duration)),
                        },
                    )
                )
            queries.append(
                (
                    "/api/search",
                    {"artist_name": artist, "track_name": title},
                )
            )
            queries.append(
                ("/api/search", {"track_name": f"{artist} {title}".strip()})
            )
            queries.append(("/api/search", {"track_name": _strip_title(title), "artist_name": artist}))

            for endpoint, params in queries:
                try:
                    data = _get_json(
                        "https://lrclib.net" + endpoint + "?" + urllib.parse.urlencode(params),
                        timeout=self.timeout,
                    )
                except (urllib.error.URLError, TimeoutError, ValueError):
                    continue
                candidates = data if isinstance(data, list) else [data]
                candidates = [row for row in candidates if isinstance(row, dict)]
                if not candidates:
                    continue

                def score(row: dict[str, Any]) -> tuple[int, int, int]:
                    exact_artist = row.get("artistName", "").lower() == artist.lower()
                    exact_title = row.get("trackName", "").lower() == title.lower()
                    close_duration = False
                    try:
                        close_duration = not duration or abs(float(row.get("duration") or 0) - duration) < 4
                    except (TypeError, ValueError):
                        pass
                    return (int(exact_artist) + int(exact_title), int(close_duration), int(bool(row.get("syncedLyrics"))))

                best = max(candidates, key=score)
                plain = best.get("syncedLyrics") or best.get("plainLyrics") or ""
                if not plain:
                    continue
                synced = _translate_synced(best.get("syncedLyrics"))
                if not synced:
                    plain_only = best.get("plainLyrics") or plain
                    synced = [
                        {"time": None, "text": line}
                        for line in plain_only.splitlines()
                        if line.strip()
                    ]
                    plain = plain_only
                return {
                    "lines": synced,
                    "plain": plain,
                    "source": "LRCLIB",
                    "synced": bool(best.get("syncedLyrics")),
                    "track": best.get("trackName"),
                    "artist": best.get("artistName"),
                }

            return {"lines": [], "plain": "", "source": None}

        return self._cached(key, 6 * 60 * 60, load)



    def artist(
        self,
        *,
        name: str,
        artist_id: str = "",
        server_info: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        name = _clean(name)
        key = f"artist:{name.lower()}:{artist_id}"
        if not name:
            return {}

        def load() -> dict[str, Any]:
            info: dict[str, Any] = {
                "name": name,
                "bio": "",
                "image": "",
                "banner": "",
                "genres": [],
                "urls": [],
                "source": [],
                "albums": [],
            }

            # Merge the server's own artist info, which may have a biography.
            if server_info:
                info["bio"] = _clean(server_info.get("biography") or "")
                image = server_info.get("largeImageUrl") or server_info.get("mediumImageUrl") or server_info.get("smallImageUrl")
                if image:
                    info["image"] = image
                similar = server_info.get("similarArtist") or []
                if isinstance(similar, dict):
                    similar = [similar]
                info["similar"] = [row.get("name") for row in similar if row.get("name")]
                if info["bio"] or image:
                    info["source"].append("Navidrome")

            # Deezer has a free, keyless artist lookup and nice artist pictures.
            try:
                query = urllib.parse.urlencode({"q": name, "limit": 5})
                data = _get_json(f"https://api.deezer.com/search/artist?{query}", timeout=self.timeout)
                artists = data.get("data") if isinstance(data, dict) else []
                artist = None
                if artists:
                    artist = next(
                        (row for row in artists if (row.get("name") or "").casefold() == name.casefold()),
                        artists[0],
                    )
                if artist:
                    deezer_id = artist.get("id")
                    info["image"] = info["image"] or artist.get("picture_xl") or artist.get("picture_big") or ""
                    info["urls"].append(
                        {"label": "Deezer", "url": artist.get("link") or f"https://www.deezer.com/artist/{deezer_id}"}
                    )
                    if deezer_id:
                        try:
                            full = _get_json(
                                f"https://api.deezer.com/artist/{deezer_id}", timeout=self.timeout
                            )
                            if isinstance(full, dict):
                                info["fans"] = full.get("nb_fan")
                                info["image"] = full.get("picture_xl") or info["image"]
                                album_data = full.get("albums") or {}
                                albums = [
                                    {
                                        "id": row.get("id"),
                                        "title": row.get("title"),
                                        "cover": row.get("cover_xl") or row.get("cover_big") or "",
                                        "date": row.get("release_date", ""),
                                    }
                                    for row in (album_data.get("data") or [])
                                    if isinstance(row, dict)
                                ]
                                info["albums"] = albums[:12]
                        except (urllib.error.URLError, TimeoutError, ValueError):
                            pass
                        try:
                            top = _get_json(
                                f"https://api.deezer.com/artist/{deezer_id}/related",
                                timeout=self.timeout,
                            )
                            related = [
                                {"name": row.get("name"), "image": row.get("picture_medium", "")}
                                for row in (top.get("data") or [])
                                if isinstance(row, dict) and row.get("name")
                            ]
                            if related:
                                info["similar"] = related[:8]
                        except (urllib.error.URLError, TimeoutError, ValueError):
                            pass
                    info["source"].append("Deezer")
            except (urllib.error.URLError, TimeoutError, ValueError):
                pass

            # TheAudioDB adds genres, style, formed year, biography and a fanart banner.
            try:
                q = quote(name)
                data = _get_json(
                    f"https://www.theaudiodb.com/api/v1/json/2/search.php?s={q}",
                    timeout=self.timeout,
                )
                artists = data.get("artists") if isinstance(data, dict) else []
                artist = artists[0] if artists else None
                if artist:
                    if not info["bio"]:
                        info["bio"] = _clean(artist.get("strBiographyEN") or artist.get("strBiography") or "")
                    if not info["image"]:
                        info["image"] = artist.get("strArtistThumb") or ""
                    if artist.get("strArtistFanart"):
                        info["banner"] = artist["strArtistFanart"]
                    elif artist.get("strArtistFanart2"):
                        info["banner"] = artist["strArtistFanart2"]
                    info["genre"] = _clean(artist.get("strGenre") or "")
                    info["style"] = _clean(artist.get("strStyle") or "")
                    info["formed"] = artist.get("intFormedYear") or ""
                    info["website"] = artist.get("strWebsite") or ""
                    info["country"] = _clean(artist.get("strCountry") or "")
                    if artist.get("strAudioDBID"):
                        info["urls"].append(
                            {
                                "label": "TheAudioDB",
                                "url": f"https://www.theaudiodb.com/artist/{artist['strAudioDBID']}",
                            }
                        )
                    for key in ("strFacebook", "strTwitter", "strInstagram"):
                        if artist.get(key):
                            url = str(artist[key])
                            if not url.startswith("http"):
                                url = "https://" + url
                            info["urls"].append({"label": key.replace("str", ""), "url": url})
                    if not info.get("albums"):
                        info["albums"] = []
                    info["source"].append("TheAudioDB")
            except (urllib.error.URLError, TimeoutError, ValueError):
                pass

            info["urls"].append(
                {
                    "label": "Wikipedia",
                    "url": "https://en.wikipedia.org/w/index.php?search=" + quote(name),
                }
            )
            info["urls"].append(
                {
                    "label": "Songsterr bass tabs",
                    "url": "https://www.songsterr.com/?inst=bass&search=" + quote(name),
                }
            )
            if info.get("bio"):
                plain_bio = re.sub(r"<[^>]+>", " ", info["bio"])
                info["bio"] = _clean(plain_bio)[:3500]
            return info

        return self._cached(key, 24 * 60 * 60, load)


# ---------------------------------------------------------------------------
# Live radio metadata (fail-soft, keyless)
# ---------------------------------------------------------------------------

_STATION_PLACEHOLDER = re.compile(
    r"(?:^|[\s\-–—|:\[\]()])(?:http|https|www\.|stream|listen|online|mp3|aac|ogg)"
    r"(?:$|[\s\-–—|:\[\]()/.]|[0-9])",
    re.I,
)
_RADIO_NAME = re.compile(r"\b(?:radio|fm|am|live|music|news|jazz|rock|pop|classical|blues|country|talk)\b", re.I)


def _decode_attr(value: str) -> str:
    return html.unescape(value or "").strip()


def _extract_meta(page: str) -> dict[str, str]:
    """Pull common OpenGraph/standard metadata out of an HTML page."""
    found: dict[str, str] = {}
    for tag in re.findall(r"<meta\b[^>]*>", page, flags=re.I):
        attrs = {}
        for key, double, single in re.findall(
            r'([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|\'([^\']*)\')', tag
        ):
            attrs[key.lower()] = _decode_attr(double or single)
        name = (attrs.get("property") or attrs.get("name") or attrs.get("itemprop") or "").lower()
        content = attrs.get("content", "")
        if name and content and name not in found:
            found[name] = content
    return found


def _safe_url(url: str) -> str | None:
    """Only allow http(s) URLs for metadata fetches and visuals."""
    try:
        parsed = urlparse(url)
    except ValueError:
        return None
    if parsed.scheme not in ("http", "https") or not parsed.netloc:
        return None
    return url


def _fetch_html(url: str, timeout: float = 8) -> tuple[str, str]:
    """Fetch a small HTML page and return (final URL, decoded body)."""
    safe = _safe_url(url)
    if not safe:
        return "", ""
    request = urllib.request.Request(
        safe,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
        },
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        content_type = response.headers.get("Content-Type", "")
        if "html" not in content_type.lower() and not content_type.lower().startswith("text/"):
            return response.geturl(), ""
        raw = response.read(400_000)
        charset = response.headers.get_content_charset() or "utf-8"
        try:
            text = raw.decode(charset, errors="replace")
        except LookupError:
            text = raw.decode("utf-8", errors="replace")
        return response.geturl(), text


def _station_name_is_descriptive(name: str) -> bool:
    """True if a station name looks like more than a bare URL/stream label."""
    name = _clean(name)
    if not name or len(name) < 4:
        return False
    lowered = name.lower()
    if lowered in {"radio", "stream", "internet radio", "untitled radio station"}:
        return False
    if lowered.startswith(("http://", "https://", "www.")):
        return False
    if lowered in {"stream", "music", "live", "radio1", "radio 1"}:
        return False
    if _STATION_PLACEHOLDER.search(name):
        return False
    return True


class RadioEnricher:
    """Best-effort online metadata for a radio station.

    Sources, in priority order:
      1. Navidrome's station record (name, homepage, coverArt)
      2. Radio Browser's community-maintained directory (tags, country, language,
         logo, codec, bitrate, votes) — https://www.radio-browser.info
      3. The station's homepage (Open Graph / title / description / favicon)
      4. Fallback icons from Google's favicon service and the stream host.

    Every source is optional; a slow or unreachable site never raises.
    """

    def __init__(self, timeout: float = 6):
        self.timeout = timeout
        self._cache: dict[str, tuple[float, dict[str, Any]]] = {}

    def _cached(self, key: str, ttl: int, loader):
        now = time.time()
        cached = self._cache.get(key)
        if cached and now - cached[0] < ttl:
            return cached[1]
        value = loader()
        if value:
            self._cache[key] = (now, value)
        return value

    def radio_info(self, station: dict[str, Any]) -> dict[str, Any]:
        station = station or {}
        name = _clean(str(station.get("name") or ""))
        stream_url = _safe_url(str(station.get("streamUrl") or "")) or ""
        homepage = _safe_url(str(station.get("homepageUrl") or "")) or ""
        key = f"radio:{name.lower()}|{stream_url}|{homepage}"
        if not name and not stream_url:
            return {}

        def load() -> dict[str, Any]:
            info: dict[str, Any] = {
                "name": name or "Internet radio",
                "streamUrl": stream_url,
                "homepageUrl": homepage,
                "originalName": name,
                "description": "",
                "image": "",
                "tags": [],
                "country": "",
                "language": "",
                "codec": "",
                "bitrate": 0,
                "votes": 0,
                "source": [],
                "streamStatus": "unknown",
                "streamTitle": "",
                "streamNowPlaying": "",
                "urls": [],
            }
            if not stream_url:
                key_part = ""
            else:
                parsed = urlparse(stream_url)
                key_part = parsed.hostname or ""
                info["streamHost"] = key_part
                info["streamPath"] = parsed.path or "/"
            if homepage:
                info["urls"].append({"label": "Station website", "url": homepage})
            elif stream_url:
                parsed = urlparse(stream_url)
                if parsed.scheme and parsed.netloc:
                    info["urls"].append({"label": "Stream", "url": f"{parsed.scheme}://{parsed.netloc}/"})

            # 2) Radio Browser directory: directory lookup by name, then by URL.
            rb_rows: list[dict[str, Any]] = []
            try:
                base = "https://de1.api.radio-browser.info/json/stations"
                query = ""
                if stream_url:
                    query = "/byurl?" + urllib.parse.urlencode(
                        {"url": stream_url, "hidebroken": "true"}
                    )
                elif name:
                    query = "/search?" + urllib.parse.urlencode(
                        {"name": name, "hidebroken": "true", "order": "votes", "reverse": "true", "limit": 5}
                    )
                if query:
                    try:
                        rb_rows = _get_json(base + query, timeout=self.timeout)
                    except (urllib.error.URLError, TimeoutError, ValueError):
                        rb_rows = []
                    if not isinstance(rb_rows, list):
                        rb_rows = []
                    # Another public mirror if the first is busy/unreachable.
                    if not rb_rows and name:
                        try:
                            rb_rows = _get_json(
                                "https://all.api.radio-browser.info/json/stations/search?"
                                + urllib.parse.urlencode(
                                    {"name": name, "hidebroken": "true", "order": "votes", "reverse": "true", "limit": 5}
                                ),
                                timeout=self.timeout,
                            )
                        except (urllib.error.URLError, TimeoutError, ValueError):
                            rb_rows = []
                        if not isinstance(rb_rows, list):
                            rb_rows = []
            except Exception:
                rb_rows = []

            if rb_rows:
                row = None
                lowered_name = name.casefold()
                for candidate in rb_rows:
                    if not isinstance(candidate, dict):
                        continue
                    candidate_name = _clean(str(candidate.get("name") or "")).casefold()
                    candidate_url = str(candidate.get("url_resolved") or candidate.get("url") or "")
                    if candidate_url and stream_url and candidate_url.rstrip("/") == stream_url.rstrip("/"):
                        row = candidate
                        break
                    if lowered_name and candidate_name == lowered_name:
                        row = candidate
                        break
                if row is None:
                    row = rb_rows[0] if isinstance(rb_rows[0], dict) else None
                if row:
                    rb_name = _clean(str(row.get("name") or ""))
                    if rb_name and (not _station_name_is_descriptive(name) or not name):
                        info["name"] = rb_name
                    if row.get("homepage"):
                        safe_home = _safe_url(str(row["homepage"]))
                        if safe_home and not info["homepageUrl"]:
                            info["homepageUrl"] = safe_home
                            info["urls"].insert(0, {"label": "Station website", "url": safe_home})
                    favicon = _safe_url(str(row.get("favicon") or ""))
                    if favicon:
                        info["image"] = favicon
                    if row.get("tags"):
                        info["tags"] = [
                            _clean(tag)
                            for tag in str(row["tags"]).split(",")
                            if _clean(tag)
                        ][:10]
                    if row.get("country"):
                        info["country"] = _clean(str(row["country"]))
                    if row.get("language"):
                        info["language"] = _clean(str(row["language"]))
                    if row.get("codec"):
                        info["codec"] = _clean(str(row["codec"])).upper()
                    info["bitrate"] = int(row.get("bitrate") or 0)
                    info["votes"] = int(row.get("votes") or 0)
                    info["source"].append("Radio Browser")

            # 3) Station homepage metadata (description, artwork, better title).
            page_url = info["homepageUrl"]
            if page_url:
                try:
                    final_url, page = _fetch_html(page_url, timeout=self.timeout)
                except (urllib.error.URLError, TimeoutError, ValueError, socket.timeout):
                    final_url, page = "", ""
                if page:
                    meta = _extract_meta(page)
                    title_match = re.search(r"<title[^>]*>(.*?)</title>", page, flags=re.I | re.S)
                    page_title = _clean(re.sub(r"<[^>]+>", " ", html.unescape(title_match.group(1)) if title_match else ""))
                    site_name = _clean(meta.get("og:site_name") or page_title)
                    if site_name and not _station_name_is_descriptive(info["name"]):
                        # Prefer a human title like "Radio Paradise" over "stream".
                        info["name"] = site_name[:90]
                    description = _clean(
                        meta.get("og:description")
                        or meta.get("description")
                        or meta.get("twitter:description")
                        or ""
                    )
                    if description:
                        info["description"] = description[:500]
                    visual = (
                        meta.get("og:image")
                        or meta.get("og:image:secure_url")
                        or meta.get("twitter:image")
                    )
                    if visual:
                        abs_visual = _safe_url(urljoin(final_url or page_url, visual))
                        if abs_visual:
                            info["image"] = abs_visual
                    if not info["image"]:
                        icon = re.search(
                            r'<link\b[^>]*rel=["\'][^"\']*(?:icon|apple-touch-icon)[^"\']*["\'][^>]*href=["\']([^"\']+)["\']',
                            page,
                            flags=re.I,
                        ) or re.search(
                            r'<link\b[^>]*href=["\']([^"\']+)["\'][^>]*rel=["\'][^"\']*(?:icon|apple-touch-icon)[^"\']*["\']',
                            page,
                            flags=re.I,
                        )
                        if icon:
                            abs_icon = _safe_url(urljoin(final_url or page_url, _decode_attr(icon.group(1))))
                            if abs_icon:
                                info["image"] = abs_icon
                    if meta or page_title:
                        info["source"].append("Station website")

            # 4) Leave artwork blank rather than inventing a remote URL: the
            # UI uses a radio glyph fallback. If Radio Browser or the homepage
            # supplied an actual station image, it will be shown through the
            # same-origin media proxy.

            # 5) Navidrome's own artwork is authoritative if we have none yet.
            if station.get("coverArt"):
                info["coverArt"] = str(station["coverArt"])

            # 6) Stream URL details even if no station website exists.
            if not info["urls"]:
                info["urls"].append(
                    {
                        "label": "Search Radio Browser",
                        "url": "https://www.radio-browser.info/search?name=" + quote(info["name"]),
                    }
                )
            return info

        return self._cached(key, 12 * 60 * 60, load)


def _parse_icy_title(value: bytes | str) -> str:
    """Extract ICY StreamTitle metadata, tolerating either common encoding."""
    text = value.decode("utf-8", errors="replace") if isinstance(value, bytes) else value
    match = re.search(r"(?:^|;)\s*StreamTitle\s*=\s*(['\"])(.*?)\1", text, flags=re.I | re.S)
    return _clean(match.group(2).replace("\\'", "'").replace('\\"', '"')) if match else ""


def _probe_icy_stream(url: str, timeout: float) -> dict[str, Any]:
    """Read one ICY metadata block without consuming the playback connection."""
    result: dict[str, Any] = {}
    request = urllib.request.Request(
        url,
        headers={"User-Agent": USER_AGENT, "Accept": "audio/*, */*", "Icy-MetaData": "1"},
    )
    try:
        with urllib.request.urlopen(request, timeout=timeout) as response:
            result["streamStatus"] = "online"
            for header, key in (("icy-name", "serverName"), ("icy-genre", "genre"), ("icy-br", "bitrate")):
                value = response.headers.get(header)
                if value:
                    result[key] = int(value) if key == "bitrate" and value.isdigit() else _clean(value)
            try:
                interval = int(response.headers.get("icy-metaint") or 0)
            except ValueError:
                interval = 0
            if interval <= 0 or interval > 4 * 1024 * 1024:
                return result
            if len(response.read(interval)) != interval:
                return result
            length_byte = response.read(1)
            if not length_byte:
                return result
            metadata_length = length_byte[0] * 16
            if metadata_length:
                title = _parse_icy_title(response.read(metadata_length))
                if title:
                    result["streamTitle"] = title
    except (urllib.error.URLError, TimeoutError, OSError, ValueError):
        pass
    return result


def probe_icecast_metadata(stream_url: str, timeout: float = 4) -> dict[str, Any]:
    """Probe Icecast status JSON, then fall back to actual ICY stream metadata."""
    result: dict[str, Any] = {"streamTitle": "", "streamStatus": "unknown"}
    url = _safe_url(stream_url)
    if not url:
        return result
    parsed = urlparse(url)
    base = f"{parsed.scheme}://{parsed.netloc}"
    try:
        data = _get_json(base + "/status-json.xsl", timeout=timeout)
        sources = ((data or {}).get("icestats") or {}).get("source") or []
        if isinstance(sources, dict):
            sources = [sources]
        chosen = None
        for source in sources:
            if not isinstance(source, dict):
                continue
            listen = str(source.get("listenurl") or "")
            if listen and parsed.path and listen.endswith(parsed.path):
                chosen = source
                break
            if chosen is None:
                chosen = source
        if chosen:
            result["streamStatus"] = "online"
            title = _clean(str(chosen.get("title") or chosen.get("yp_currently_playing") or ""))
            if title:
                result["streamTitle"] = title
            for key, meta_key in (("genre", "genre"), ("server_name", "serverName"), ("server_description", "description")):
                if chosen.get(key):
                    result[meta_key] = _clean(str(chosen[key]))
            if chosen.get("listeners") is not None:
                try:
                    result["listeners"] = int(chosen["listeners"])
                except (TypeError, ValueError):
                    pass
    except Exception:
        pass
    if not result.get("streamTitle"):
        result.update({key: value for key, value in _probe_icy_stream(url, timeout).items() if value not in ("", None)})
    return result
