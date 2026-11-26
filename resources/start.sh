#!/bin/sh
cd "$(dirname "$0")" || exit 1
stty -echo 2>/dev/null
exec ./run
