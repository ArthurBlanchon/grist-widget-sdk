#!/bin/sh
# sh down.sh: stops the site and removes this round's Grists, and only them
cd "$(dirname "$0")"; docker rm -fv $(docker ps -a --format '{{.Names}}' | grep '^finition-grist-') > /dev/null 2>&1; [ -f serve.pid ] && P=$(cat serve.pid) && [ "$(readlink /proc/$P/cwd 2>/dev/null)" = "$PWD" ] && kill $P; rm -f serve.pid docs-*.json; exit 0
