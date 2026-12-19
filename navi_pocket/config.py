"""Tiny JSON configuration store for server profiles and playback settings."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any


DEFAULT_CONFIG: dict[str, Any] = {
    "profiles": [],
    "active_profile": None,
    "settings": {
        "eqEnabled": False,
        "eqBands": [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
        "volume": 0.8,
        "muted": False,
        "shuffle": False,
        "repeat": "off",
        "crossfade": False,
        "theme": "dark",
    },
}


def config_dir() -> Path:
    override = os.environ.get("NAVI_POCKET_HOME")
    if override:
        return Path(override).expanduser()
    xdg = os.environ.get("XDG_CONFIG_HOME")
    return (Path(xdg).expanduser() if xdg else Path.home() / ".config") / "navi-pocket"


def config_path() -> Path:
    return config_dir() / "config.json"


def load_config() -> dict[str, Any]:
    path = config_path()
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError, OSError):
        data = {}
    merged = json.loads(json.dumps(DEFAULT_CONFIG))
    if isinstance(data, dict):
        merged.update({k: v for k, v in data.items() if k not in ("settings", "profiles")})
        if isinstance(data.get("profiles"), list):
            merged["profiles"] = [p for p in data["profiles"] if isinstance(p, dict)]
        if isinstance(data.get("settings"), dict):
            merged["settings"].update(data["settings"])
    return merged


def save_config(data: dict[str, Any]) -> None:
    path = config_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2), encoding="utf-8")
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    tmp.replace(path)
