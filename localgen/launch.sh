#!/bin/sh
set -eu
HERE=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
export HF_HUB_OFFLINE="${HF_HUB_OFFLINE:-1}"
exec python3 "$HERE/server.py" "$@"
