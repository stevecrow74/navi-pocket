"""Unit and integration tests for Navi Pocket's server and API layer."""

from __future__ import annotations

import json
import os
import sys
import tempfile
import threading
import unittest
from unittest.mock import patch
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

from mock_subsonic import MockSubsonicServer  # noqa: E402
from navi_pocket import __version__  # noqa: E402
from navi_pocket.enrich import Enrichment, _parse_synced  # noqa: E402
from navi_pocket.subsonic import SubsonicClient, SubsonicError  # noqa: E402
from navi_pocket.desktop import browser_arguments, external_browser_arguments  # noqa: E402


class DesktopLauncherTests(unittest.TestCase):
    def test_chromium_launches_fullscreen_in_kiosk_mode(self):
        args = browser_arguments("/usr/bin/chromium", "http://127.0.0.1:9000/", "/tmp/navi-profile")
        self.assertIn("--kiosk", args)
        self.assertNotIn("--app=http://127.0.0.1:9000/", args)
        self.assertEqual(args[-1], "http://127.0.0.1:9000/")

    def test_firefox_uses_kiosk_mode(self):
        args = browser_arguments("/usr/bin/firefox", "http://127.0.0.1:9000/", "/tmp/navi-profile")
        self.assertIn("--kiosk", args)
        self.assertEqual(args[-1], "http://127.0.0.1:9000/")

    def test_external_chromium_window_is_not_kiosk(self):
        args = external_browser_arguments(
            "/usr/bin/chromium", "https://www.songsterr.com/?search=test", "/tmp/navi-profile"
        )
        self.assertIn("--new-window", args)
        self.assertNotIn("--kiosk", args)
        self.assertIn("--user-data-dir=/tmp/navi-profile/songsterr-chromium", args)
        self.assertEqual(args[-1], "https://www.songsterr.com/?search=test")

    def test_external_firefox_window_is_not_kiosk(self):
        args = external_browser_arguments(
            "/usr/bin/firefox", "https://www.songsterr.com/?search=test", "/tmp/navi-profile"
        )
        self.assertIn("--new-window", args)
        self.assertNotIn("--kiosk", args)
        self.assertEqual(args[-1], "https://www.songsterr.com/?search=test")


class SubsonicClientTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.mock = MockSubsonicServer()
        cls.thread = threading.Thread(target=cls.mock.serve_forever, daemon=True)
        cls.thread.start()
        cls.url = f"http://127.0.0.1:{cls.mock.port}"

    @classmethod
    def tearDownClass(cls):
        cls.mock.shutdown()
        cls.mock.server_close()

    def client(self, password="demo"):
        return SubsonicClient(self.url + "/", "demo", password)

    def test_ping_and_url_normalization(self):
        self.assertIn("version", self.client().ping())
        bare = self.client().server.removeprefix("http://")
        self.assertEqual(SubsonicClient(bare, "demo", "demo").server, "http://" + bare)

    def test_bad_password_is_reported(self):
        with self.assertRaises(SubsonicError) as ctx:
            self.client("wrong").ping()
        self.assertEqual(ctx.exception.code, 40)

    def test_library_endpoints(self):
        client = self.client()
        artists = client.get_artists()
        self.assertTrue(artists and artists[0]["artist"])
        artist = client.get_artist("ar-1")
        self.assertEqual(artist["name"], "The Ember Quartet")
        self.assertEqual({album["id"] for album in artist["album"]}, {"al-1000", "al-4000"})
        album = client.get_album("al-1000")
        self.assertEqual(album["name"], "Midnight Oil")
        self.assertEqual([song["title"] for song in album["song"]], ["First Light", "Signal Fire", "Afterglow"])
        newest = client.get_album_list("newest", size=2)
        self.assertEqual(newest[0]["id"], "al-1000")
        self.assertEqual(len(newest), 2)
        self.assertEqual(len(client.get_music_folders()), 2)

    def test_search_playlists_folders_and_stars(self):
        client = self.client()
        result = client.search3("ember")
        self.assertTrue(any(song["title"] == "First Light" for song in result["songs"]))
        self.assertTrue(any(album["name"] == "Midnight Oil" for album in result["albums"]))
        self.assertTrue(any(artist["name"] == "The Ember Quartet" for artist in result["artists"]))
        playlist = client.get_playlist("pl-1")
        self.assertEqual(playlist["name"], "Road Trip")
        self.assertEqual([entry["id"] for entry in playlist["entry"]], ["s-201", "s-101"])
        directory = client.get_music_directory("dir-a")
        self.assertEqual({child["title"] for child in directory["child"]}, {"The Ember Quartet", "Mara Voss", "Kestrel"})
        client.set_star("s-101", True)
        self.assertTrue(self.client().get_album("al-1000")["song"][0]["starred"])
        client.set_star("s-101", False)

    def test_playlist_mutations(self):
        client = self.client()
        before = len(client.get_playlists())
        created = client.create_playlist("API Test List", ["s-101"])
        playlist_id = created["id"]
        self.assertEqual(len(client.get_playlists()), before + 1)
        client.update_playlist(playlist_id, add_song_ids=["s-102"])
        playlist = client.get_playlist(playlist_id)
        self.assertEqual([entry["id"] for entry in playlist["entry"]], ["s-101", "s-102"])
        client.update_playlist(playlist_id, remove_song_indexes=[0])
        playlist = client.get_playlist(playlist_id)
        self.assertEqual([entry["id"] for entry in playlist["entry"]], ["s-102"])
        client.update_playlist(playlist_id, name="Renamed")
        self.assertEqual(client.get_playlist(playlist_id)["name"], "Renamed")
        client.delete_playlist(playlist_id)
        self.assertEqual(len(client.get_playlists()), before)

    def test_server_lyrics_and_fallback_shape(self):
        client = self.client()
        lyrics = client.get_lyrics("The Ember Quartet", "First Light")
        self.assertIn("Server lyric line one", lyrics["value"])
        self.assertEqual(client.get_lyrics("Mara Voss", "Low Tide"), {})

    def test_synced_lrc_parser_handles_fractional_times(self):
        parsed = _parse_synced("[00:12.50]Hello\n[01:02.123][01:05.0]Again")
        self.assertEqual(parsed[0], {"time": 12.5, "text": "Hello"})
        self.assertEqual(parsed[1]["time"], 62.123)
        self.assertEqual(parsed[2]["text"], "Again")

    def test_radio_station_endpoints(self):
        client = self.client()
        stations = client.get_radio_stations()
        self.assertEqual({row["id"] for row in stations}, {"radio-1", "radio-2"})
        self.assertIn("/rest/stream.view?id=radio", stations[0]["streamUrl"])
        client.create_radio_station("API Radio", "http://127.0.0.1:1/api", "https://example.org/api")
        named = next(row for row in client.get_radio_stations() if row["name"] == "API Radio")
        self.assertEqual(named["homepageUrl"], "https://example.org/api")
        client.update_radio_station(named["id"], "API Radio 2", "http://127.0.0.1:1/api2", "")
        renamed = next(row for row in client.get_radio_stations() if row["id"] == named["id"])
        self.assertEqual((renamed["name"], renamed["streamUrl"], renamed["homepageUrl"]), ("API Radio 2", "http://127.0.0.1:1/api2", ""))
        client.delete_radio_station(named["id"])
        self.assertNotIn(named["id"], {row["id"] for row in client.get_radio_stations()})

    def test_radio_metadata_helpers(self):
        from navi_pocket.enrich import _extract_meta, _parse_icy_title, _safe_url, _station_name_is_descriptive

        meta = _extract_meta('<html><head><meta property="og:image" content="/logo.png?v=1&amp;x=2"><meta name="description" content="An independent station"><title>Radio Example</title></head></html>')
        self.assertEqual(meta["og:image"], "/logo.png?v=1&x=2")
        self.assertEqual(meta["description"], "An independent station")
        self.assertTrue(_station_name_is_descriptive("Radio Paradise"))
        self.assertFalse(_station_name_is_descriptive("http://stream.example.com:8000/live"))
        self.assertFalse(_station_name_is_descriptive("stream"))
        self.assertEqual(_safe_url("javascript:alert(1)"), None)
        self.assertEqual(_safe_url("https://example.org/a"), "https://example.org/a")
        self.assertEqual(_parse_icy_title(b"StreamTitle='The Artist - The Song';StreamUrl='';"), "The Artist - The Song")
        self.assertEqual(_parse_icy_title('StreamTitle="Title by Artist";'), "Title by Artist")

    def test_icy_stream_metadata_fallback(self):
        from io import BytesIO
        from navi_pocket.enrich import _probe_icy_stream
        title = b"StreamTitle='Live Artist - Live Track';"
        padded = title + (b"\\0" * ((16 - len(title) % 16) % 16))
        payload = b"audio" + bytes([len(padded) // 16]) + padded
        class FakeResponse:
            status = 200
            headers = {"icy-metaint": "5", "icy-name": "Test FM", "icy-br": "128"}

            def __init__(self):
                self.stream = BytesIO(payload)

            def __enter__(self):
                return self
            def __exit__(self, *_args):
                return False
            def read(self, size=-1):
                return self.stream.read(size)

        with patch("navi_pocket.enrich.urllib.request.urlopen", return_value=FakeResponse()):
            metadata = _probe_icy_stream("https://radio.example/live", timeout=1)
        self.assertEqual(metadata["streamTitle"], "Live Artist - Live Track")
        self.assertEqual(metadata["serverName"], "Test FM")
        self.assertEqual(metadata["bitrate"], 128)


class LocalAppTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        os.environ["NAVI_POCKET_HOME"] = cls.tmp.name
        from navi_pocket.server import create_server

        cls.mock = MockSubsonicServer()
        cls.mock_thread = threading.Thread(target=cls.mock.serve_forever, daemon=True)
        cls.mock_thread.start()
        cls.mock_url = f"http://127.0.0.1:{cls.mock.port}"

        cls.app = create_server("127.0.0.1", 0)
        cls.app_thread = threading.Thread(target=cls.app.serve_forever, daemon=True)
        cls.app_thread.start()
        cls.base = f"http://127.0.0.1:{cls.app.port}"

    @classmethod
    def tearDownClass(cls):
        cls.app.shutdown(); cls.app.server_close()
        cls.mock.shutdown(); cls.mock.server_close()
        cls.tmp.cleanup()
        os.environ.pop("NAVI_POCKET_HOME", None)

    def request(self, path, method="GET", body=None, headers=None):
        data = None
        request_headers = dict(headers or {})
        if body is not None:
            data = json.dumps(body).encode()
            request_headers["Content-Type"] = "application/json"
        request = urllib.request.Request(self.base + path, data=data, method=method, headers=request_headers)
        try:
            with urllib.request.urlopen(request, timeout=10) as response:
                return response.status, dict(response.headers), response.read()
        except urllib.error.HTTPError as exc:
            return exc.code, dict(exc.headers), exc.read()

    def api(self, path, method="GET", body=None):
        status, _, payload = self.request(path, method, body)
        return status, json.loads(payload)

    def test_01_bootstrap_and_static_ui(self):
        status, data = self.api("/navi-api/bootstrap")
        self.assertEqual(status, 200)
        self.assertEqual(data["name"], "Navi Pocket")
        self.assertEqual(data["version"], __version__)
        self.assertIsNone(data["profile"])
        status, headers, body = self.request("/")
        self.assertEqual(status, 200)
        self.assertIn(b"Navi Pocket", body)
        self.assertIn("text/html", headers["Content-Type"])
        self.assertEqual(self.request("/navi-api/unknown")[0], 404)
        # API requires an active profile.
        status, data = self.api("/navi-api/artists")
        self.assertEqual(status, 400)

    def test_songsterr_opens_in_external_browser_and_rejects_other_hosts(self):
        opened = []
        with patch.object(self.app, "external_url_opener", opened.append):
            status, data = self.api(
                "/navi-api/open-external",
                "POST",
                {"url": "https://www.songsterr.com/?inst=bass&search=Test"},
            )
            self.assertEqual(status, 200)
            self.assertTrue(data["ok"])
            self.assertEqual(
                opened, ["https://www.songsterr.com/?inst=bass&search=Test"]
            )
            status, data = self.api(
                "/navi-api/open-external",
                "POST",
                {"url": "https://songsterr.com.attacker.example/"},
            )
            self.assertEqual(status, 400)
            self.assertIn("Songsterr", data["error"])
            self.assertEqual(len(opened), 1)

    def test_02_profile_connect_and_switch(self):
        status, data = self.api("/navi-api/profiles", "POST", {
            "name": "Home", "url": self.mock_url, "username": "demo", "password": "wrong",
        })
        self.assertEqual(status, 400)
        self.assertIn("password", data["error"].lower())

        status, data = self.api("/navi-api/profiles", "POST", {
            "name": "Home", "url": self.mock_url, "username": "demo", "password": "demo",
        })
        self.assertEqual(status, 200)
        self.assertEqual(data["profile"]["name"], "Home")
        self.assertNotIn("password", data["profile"])
        self.assertEqual(data["serverInfo"]["friendlyName"], "Mock Navidrome")
        first_id = data["profile"]["id"]

        status, data = self.api("/navi-api/profiles", "POST", {
            "name": "Web copy", "url": self.mock_url + "/", "username": "demo", "password": "demo", "activate": False,
        })
        self.assertEqual(status, 200)
        self.assertEqual(len(data["profiles"]), 1)  # same URL + user updates same profile

        status, boot = self.api("/navi-api/bootstrap")
        self.assertEqual(boot["profile"]["id"], first_id)
        self.assertEqual(boot["serverInfo"]["friendlyName"], "Mock Navidrome")

    def test_03_browse_api(self):
        status, data = self.api("/navi-api/artists")
        self.assertEqual(status, 200)
        self.assertEqual({artist["id"] for artist in data["artists"]}, {"ar-1", "ar-2", "ar-3"})

        status, data = self.api("/navi-api/artist?id=ar-1")
        self.assertEqual(status, 200)
        self.assertEqual(len(data["artist"]["albums"]), 2)

        status, data = self.api("/navi-api/album?id=al-1000")
        self.assertEqual(status, 200)
        self.assertEqual(len(data["album"]["songs"]), 3)
        self.assertEqual(data["album"]["songs"][0]["title"], "First Light")

        status, data = self.api("/navi-api/album-list?type=newest&size=2")
        self.assertEqual(status, 200)
        self.assertEqual([album["id"] for album in data["albums"]], ["al-1000", "al-2000"])

        status, data = self.api("/navi-api/search?q=low&songs=10&albums=5&artists=5")
        self.assertEqual(status, 200)
        self.assertTrue(any(song["title"] == "Low Tide" for song in data["songs"]))
        self.assertEqual(data["albums"][0]["name"], "Low Tide")

        status, data = self.api("/navi-api/folders")
        self.assertEqual([folder["id"] for folder in data["folders"]], ["mf-1", "mf-2"])
        status, data = self.api("/navi-api/directory?id=dir-a")
        self.assertEqual(len(data["directory"]["entries"]), 3)
        self.assertTrue(all(entry["isDir"] for entry in data["directory"]["entries"]))
        status, data = self.api("/navi-api/directory?id=dir-ember-mid")
        self.assertEqual([song["title"] for song in data["directory"]["entries"]], ["First Light", "Signal Fire", "Afterglow"])

    def test_04_playlist_api_and_validation(self):
        status, data = self.api("/navi-api/playlists")
        self.assertEqual(status, 200)
        self.assertEqual(len(data["playlists"]), 2)

        status, data = self.api("/navi-api/playlists/create", "POST", {"name": "  "})
        self.assertEqual(status, 400)

        status, data = self.api("/navi-api/playlists/create", "POST", {"name": "Bowman Test", "songIds": ["s-101"]})
        self.assertEqual(status, 201)
        playlist_id = data["playlist"]["id"]
        status, _ = self.api("/navi-api/playlists/update", "POST", {"playlistId": playlist_id, "addSongIds": ["s-102"]})
        self.assertEqual(status, 200)
        status, data = self.api(f"/navi-api/playlist?id={playlist_id}")
        self.assertEqual([song["id"] for song in data["playlist"]["songs"]], ["s-101", "s-102"])
        status, _ = self.api("/navi-api/playlists/update", "POST", {"playlistId": playlist_id, "removeSongIndexes": [0]})
        self.assertEqual(status, 200)
        status, data = self.api(f"/navi-api/playlist?id={playlist_id}")
        self.assertEqual([song["id"] for song in data["playlist"]["songs"]], ["s-102"])
        status, _ = self.api("/navi-api/playlists/delete", "POST", {"id": playlist_id})
        self.assertEqual(status, 200)
        status, _ = self.api(f"/navi-api/playlist?id={playlist_id}")
        self.assertEqual(status, 400)

    def test_05_media_proxy_stream_and_range(self):
        status, headers, body = self.request("/navi-media/stream?id=s-101")
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Type"], "audio/wav")
        self.assertEqual(body[:4], b"RIFF")
        self.assertGreater(len(body), 4000)

        status, headers, partial = self.request("/navi-media/stream?id=s-101", headers={"Range": "bytes=0-11"})
        self.assertEqual(status, 206)
        self.assertEqual(partial, body[:12])
        self.assertEqual(headers["Content-Range"], "bytes 0-11/%d" % len(body))

        status, headers, image = self.request("/navi-media/cover?id=al-1000&size=200")
        self.assertEqual(status, 200)
        self.assertEqual(image[:8], b"\x89PNG\r\n\x1a\n")

        status, _, _ = self.request("/navi-media/stream")
        self.assertEqual(status, 400)
        status, _, _ = self.request("/navi-media/cover?id=nope")
        self.assertEqual(status, 200)  # mock still generates a placeholder

    def test_06_lyrics_artist_info_settings_and_stars(self):
        status, data = self.api("/navi-api/lyrics?artist=Mara%20Voss&title=Low%20Tide&duration=550&songId=s-201")
        self.assertEqual(status, 200)
        self.assertIn("lines", data)
        self.assertIn("source", data)

        status, data = self.api("/navi-api/artist-info?artistId=ar-1&name=The%20Ember%20Quartet")
        self.assertEqual(status, 200)
        self.assertEqual(data["name"], "The Ember Quartet")
        self.assertIn("urls", data)
        self.assertIn("albums", data)

        status, data = self.api("/navi-api/settings", "POST", {"eqEnabled": True, "eqBands": [3, 2, 1, 0, 0, 0, 0, 1, 2, 3], "volume": 0.42, "theme": "raspberry-pi"})
        self.assertEqual(status, 200)
        self.assertEqual(data["settings"]["eqBands"][0], 3)
        self.assertEqual(data["settings"]["theme"], "raspberry-pi")
        status, data = self.api("/navi-api/settings", "POST", {"theme": "solarized-ultra"})
        self.assertEqual(status, 200)
        self.assertEqual(data["settings"]["theme"], "dark")
        status, data = self.api("/navi-api/settings", "POST", {"theme": "light"})
        self.assertEqual(status, 200)
        self.assertEqual(data["settings"]["theme"], "light")
        status, boot = self.api("/navi-api/bootstrap")
        self.assertEqual(boot["settings"]["volume"], 0.42)
        self.assertTrue(boot["settings"]["eqEnabled"])
        self.assertEqual(boot["settings"]["theme"], "light")

        status, _ = self.api("/navi-api/star", "POST", {"id": "s-103", "starred": True})
        self.assertEqual(status, 200)
        status, data = self.api("/navi-api/album?id=al-1000")
        self.assertTrue(data["album"]["songs"][2]["starred"])
        status, _ = self.api("/navi-api/star", "POST", {"id": "s-103", "starred": False})
        status, _ = self.api("/navi-api/scrobble", "POST", {"id": "s-101", "submission": True})
        self.assertEqual(status, 200)

    def test_07_unknown_routes_and_path_traversal(self):
        status, _, _ = self.request("/navi-api/nope")
        self.assertEqual(status, 404)
        # A literal path with .. is normalized by clients/proxies; an encoded
        # traversal attempt must never read a file outside the static root.
        status, _, body = self.request("/..%2f..%2fetc/passwd")
        self.assertNotIn(b"root:", body)
        status, _, body = self.request("/assets/../../etc/passwd")
        self.assertNotIn(b"root:", body)
        status, _, body = self.request("/styles.css")
        self.assertEqual(status, 200)
        self.assertIn(b"--accent", body)

    def test_close_endpoint_shuts_down_local_server(self):
        from navi_pocket.server import create_server
        server = create_server("127.0.0.1", 0)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            request = urllib.request.Request(
                f"http://127.0.0.1:{server.port}/navi-api/close",
                data=b"{}", method="POST", headers={"Content-Type": "application/json"},
            )
            with urllib.request.urlopen(request, timeout=3) as response:
                self.assertTrue(json.loads(response.read())["ok"])
            thread.join(timeout=3)
            self.assertFalse(thread.is_alive())
            self.assertTrue(server.close_requested.is_set())
        finally:
            if thread.is_alive():
                server.shutdown()
            server.server_close()

    def test_07b_radio_api_crud_and_search(self):
        status, data = self.api("/navi-api/radios")
        self.assertEqual(status, 200)
        self.assertEqual([r["name"] for r in data["radios"]], ["1.FM - Absolute Radio", "Local Test FM"])
        self.assertEqual(data["radios"][0]["homepageUrl"], "https://example.com/radio-one")

        status, data = self.api("/navi-api/radios/create", "POST", {"name": "  "})
        self.assertEqual(status, 400)
        status, data = self.api("/navi-api/radios/create", "POST", {"name": "Bad Stream", "streamUrl": "javascript:alert(1)"})
        self.assertEqual(status, 400)

        status, data = self.api("/navi-api/radios/create", "POST", {
            "name": "QA Radio", "streamUrl": "http://127.0.0.1:9/live", "homepageUrl": "https://example.org/qa",
        })
        self.assertEqual(status, 201)
        created = next(r for r in data["radios"] if r["name"] == "QA Radio")
        self.assertEqual(created["homepageUrl"], "https://example.org/qa")

        status, data = self.api("/navi-api/radios/update", "POST", {"id": created["id"], "name": "QA Radio 2", "streamUrl": "http://127.0.0.1:9/live2"})
        self.assertEqual(status, 200)
        updated = next(r for r in data["radios"] if r["id"] == created["id"])
        self.assertEqual((updated["name"], updated["streamUrl"]), ("QA Radio 2", "http://127.0.0.1:9/live2"))

        status, data = self.api("/navi-api/search?q=radio&songs=5&albums=5&artists=5")
        self.assertEqual(status, 200)
        self.assertEqual({r["id"] for r in data["radios"]}, {"radio-1", created["id"]})

        status, data = self.api("/navi-api/radios/delete", "POST", {"id": created["id"]})
        self.assertEqual(status, 200)
        status, data = self.api("/navi-api/radios")
        self.assertEqual(len(data["radios"]), 2)

    def test_07c_radio_info_and_media_proxy(self):
        from navi_pocket.enrich import RadioEnricher, probe_icecast_metadata

        # A stub enricher keeps the test offline while proving the endpoint wiring.
        class StubRadio:
            def radio_info(self, station):
                return {
                    "name": station.get("name") or "Internet radio",
                    "streamUrl": station.get("streamUrl", ""),
                    "homepageUrl": station.get("homepageUrl", ""),
                    "description": "A stub station description",
                    "image": "https://example.org/logo.png",
                    "tags": ["rock", "indie"], "country": "Testland", "language": "en",
                    "codec": "MP3", "bitrate": 128, "votes": 42, "source": ["Stub"],
                    "urls": [{"label": "Station website", "url": station.get("homepageUrl", "")}],
                }

        original = self.app.state.radio
        self.app.state.radio = StubRadio()
        try:
            status, data = self.api("/navi-api/radio-info?id=radio-1")
            self.assertEqual(status, 200)
            self.assertEqual(data["name"], "1.FM - Absolute Radio")
            self.assertEqual(data["description"], "A stub station description")
            self.assertEqual(data["tags"], ["rock", "indie"])
            self.assertEqual(data["homepageUrl"], "https://example.com/radio-one")
            self.assertIn("streamStatus", data)
        finally:
            self.app.state.radio = original

        # A station that isn't in Navidrome can still be described by name/URL.
        status, data = self.api("/navi-api/radio-info?name=Direct%20FM&streamUrl=http%3A%2F%2F127.0.0.1%3A9%2Flive")
        self.assertEqual(status, 200)
        self.assertEqual(data["name"], "Direct FM")

        # Station artwork proxy rejects non-URLs and non-http schemes.
        status, _, _ = self.request("/navi-media/radio-image?url=javascript%3Aalert(1)")
        self.assertEqual(status, 404)
        status, _, _ = self.request("/navi-media/radio-image?url=")
        self.assertEqual(status, 404)

        # Stream proxy rejects missing/invalid URLs.
        status, _, _ = self.request("/navi-media/radio-stream")
        self.assertEqual(status, 400)
        status, _, _ = self.request("/navi-media/radio-stream?url=ftp%3A%2F%2Fexample.org%2Fstream")
        self.assertEqual(status, 400)

        # A station stream on a private/local address is allowed and proxied.
        status, headers, body = self.request("/navi-media/radio-stream?url=" + urllib.parse.quote(self.mock_url + "/rest/stream.view?id=radio&u=demo&p=demo&v=1.16.1&c=test&f=json", safe=""))
        self.assertEqual(status, 200)
        self.assertEqual(headers["Content-Type"], "audio/wav")
        self.assertEqual(body[:4], b"RIFF")

        # Metadata units: enrichment never raises on an unreachable host.
        info = RadioEnricher(timeout=0.2).radio_info({"name": "stream", "streamUrl": "http://127.0.0.1:9/live", "homepageUrl": ""})
        self.assertIn("name", info)
        self.assertIn("urls", info)
        ice = probe_icecast_metadata("http://127.0.0.1:9/live", timeout=0.2)
        self.assertEqual(ice["streamStatus"], "unknown")

    def test_08_enrichment_parses_lrclib_shaped_data(self):
        enrichment = Enrichment(timeout=1)
        result = enrichment.lyrics(
            artist="The Ember Quartet", title="First Light",
            server_lyrics={"value": "Server lyric line one\nServer lyric line two"},
            song_id="s-101",
        )
        self.assertEqual(result["source"], "Navidrome")
        self.assertEqual([line["text"] for line in result["lines"]], ["Server lyric line one", "Server lyric line two"])


if __name__ == "__main__":
    unittest.main(verbosity=2)
