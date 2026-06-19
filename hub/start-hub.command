#!/bin/bash
# Plainware Hub (macOS/Linux). Requires Node.js installed.
# First time: run  chmod +x start-hub.command  to make it double-clickable.
# Add --lan to share on your network:  ./start-hub.command --lan
cd "$(dirname "$0")"
node server.mjs "$@"
