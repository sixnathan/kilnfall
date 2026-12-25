#!/bin/sh
# Run before every commit. Gives all the game's files one version, so a browser never mixes old ones with new.
cd "$(dirname "$0")" && v=$(cat src/*.js | shasum | cut -c1-8) && python3 - "$v" <<'P'
import re, sys, glob
v = sys.argv[1]; m = ','.join(f'"./{f}":"./{f}?v={v}"' for f in sorted(glob.glob('src/*.js')))
s = open('index.html').read()
s = re.sub(r'<script type="importmap">.*?</script>', '<script type="importmap">{"imports":{"three":"./vendor/three.module.min.js",' + m + '}}</script>', s)
s = re.sub(r'src="\./src/main\.js[^"]*"', f'src="./src/main.js?v={v}"', s); open('index.html', 'w').write(s); print('stamped', v)
P
