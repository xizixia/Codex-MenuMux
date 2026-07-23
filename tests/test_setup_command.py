import os
from pathlib import Path

import pytest


def test_setup_command_offers_install_and_uninstall_choices():
    path = Path("setup.command")
    text = path.read_text(encoding="utf-8")

    assert text.startswith("#!/bin/sh")
    assert "ResponseBridge Setup" in text
    assert "[1]" in text and "Install ResponseBridge" in text
    assert "[2]" in text and "Uninstall ResponseBridge" in text
    assert "[3]" in text and "Update ResponseBridge" in text
    assert 'CODEX_MATE_BIN="./CodexMate"' in text
    assert "ResponseBridge-macos.zip" in text
    assert 'INSTALL_ROOT="$HOME/Applications/ResponseBridge"' in text
    assert "-m pip install -e ." in text
    assert '-m codex_mate "$@"' in text
    assert "run_codex_mate setup" in text
    assert "run_codex_mate remove" in text
    assert "run_codex_mate update" in text
    assert "Installing the ResponseBridge LaunchAgent and transparent watcher" in text
    assert "legacy app shortcut" in text
    assert "Installing Codex Mate app" not in text


def test_setup_command_is_executable():
    if os.name == "nt":
        pytest.skip("POSIX executable bits are not meaningful on Windows")
    mode = Path("setup.command").stat().st_mode

    assert mode & 0o111
