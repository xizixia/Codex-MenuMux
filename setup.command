#!/bin/sh
set -eu

cd "$(dirname "$0")"
CODEX_MATE_BIN="./CodexMate"
INSTALL_ROOT="$HOME/Applications/ResponseBridge"

if [ -n "${TERM:-}" ] && [ "${TERM:-}" != "dumb" ]; then
  clear || true
fi
printf '%s\n' '========================================'
printf '%s\n' '           ResponseBridge Setup'
printf '%s\n' '========================================'
printf '\n'
printf '%s\n' '[1] Install ResponseBridge'
printf '%s\n' '[2] Uninstall ResponseBridge'
printf '%s\n' '[3] Update ResponseBridge'
printf '%s\n' '[4] Export diagnostic logs'
printf '%s\n' '[5] Exit'
printf '\n'
printf '%s' 'Please select an option [1-5]: '
read choice

find_python() {
  if command -v python3 >/dev/null 2>&1; then
    command -v python3
    return
  fi
  if command -v python >/dev/null 2>&1; then
    command -v python
    return
  fi
  return 1
}

PYTHON_BIN="$(find_python || true)"

run_codex_mate() {
  if [ -x "$CODEX_MATE_BIN" ]; then
    "$CODEX_MATE_BIN" "$@"
    return
  fi
  if [ -n "${PYTHON_BIN}" ]; then
    "$PYTHON_BIN" -m codex_mate "$@"
    return
  fi
  printf '\n%s\n' 'Python was not found and the bundled CodexMate executable is not in this folder.'
  printf '%s\n' 'Download ResponseBridge-macos.zip from the latest GitHub Release, unzip it, then run setup.command again.'
  printf '\n%s' 'Press Enter to close...'
  read _
  exit 1
}

run_install() {
  if [ ! -x "$CODEX_MATE_BIN" ]; then
    if [ -z "${PYTHON_BIN}" ]; then
      run_codex_mate setup
    fi
    printf '\n%s\n' 'Installing Python package...'
    "$PYTHON_BIN" -m pip install -e .
  else
    if [ "$(pwd -P)" != "$(dirname "$INSTALL_ROOT")/$(basename "$INSTALL_ROOT")" ]; then
      printf '\n%s\n' "Installing bundled files to $INSTALL_ROOT ..."
      mkdir -p "$INSTALL_ROOT"
      cp "$CODEX_MATE_BIN" "$INSTALL_ROOT/CodexMate"
      cp "$0" "$INSTALL_ROOT/setup.command"
      if [ -f "README.md" ]; then cp "README.md" "$INSTALL_ROOT/README.md"; fi
      if [ -f "README.zh-CN.md" ]; then cp "README.zh-CN.md" "$INSTALL_ROOT/README.zh-CN.md"; fi
    fi
    chmod +x "$INSTALL_ROOT/CodexMate" "$INSTALL_ROOT/setup.command"
    CODEX_MATE_BIN="$INSTALL_ROOT/CodexMate"
  fi
  printf '\n%s\n' 'Installing the ResponseBridge LaunchAgent and transparent watcher...'
  run_codex_mate setup
  printf '\n%s\n' 'ResponseBridge installed successfully.'
  printf '%s\n' 'You can keep launching the Codex desktop app normally; ResponseBridge will take over automatically.'
}

run_uninstall() {
  printf '\n%s\n' 'Uninstalling the ResponseBridge LaunchAgent, transparent watcher, and legacy app shortcut...'
  run_codex_mate remove
  printf '\n%s\n' 'ResponseBridge uninstalled successfully.'
}

run_update() {
  printf '\n%s\n' 'Updating ResponseBridge from GitHub Release...'
  if [ -x "$CODEX_MATE_BIN" ]; then
    printf '%s\n' 'Bundled executable installs are updated by downloading the latest ResponseBridge-macos.zip and running setup.command again.'
  else
    run_codex_mate update
    printf '\n%s\n' 'ResponseBridge update finished.'
  fi
}

run_logs() {
  printf '\n%s\n' 'Exporting diagnostic logs...'
  run_codex_mate logs
  printf '\n%s\n' 'Please send the generated CodexMate-diagnostics zip file to the maintainer.'
}

case "$choice" in
  1) run_install ;;
  2) run_uninstall ;;
  3) run_update ;;
  4) run_logs ;;
  5) exit 0 ;;
  *)
    printf '\n%s\n' 'Invalid choice.'
    printf '\n%s' 'Press Enter to close...'
    read _
    exit 1
    ;;
esac

printf '\n%s' 'Press Enter to close...'
read _
