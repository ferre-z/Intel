#!/usr/bin/env bash
export INTEL_DATA_DIR="$HOME/intel-news"
exec /usr/bin/electron42 /usr/lib/intel-news/main.js "$@"
