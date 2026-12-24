#!/bin/bash
# go.sh names...: draw the moments that were written down, side by side, into shots/name.jpg
for n in "$@"; do NODE_PATH=$(npm root -g) node pic.cjs $n 2>&1 & done; wait
