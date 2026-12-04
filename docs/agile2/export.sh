#!/usr/bin/env bash
# Export each page of agile2.drawio to img/diagram-N.svg in a form typst can render,
# then compile agile2.pdf.
set -euo pipefail
cd "$(dirname "$0")"
for i in 1 2 3 4 5; do
	drawio -x -f svg -p "$i" -b 10 -o "img/diagram-$i.svg" agile2.drawio --no-sandbox >/dev/null 2>&1
	python3 - "img/diagram-$i.svg" <<'PY'
import re, sys
p = sys.argv[1]
s = open(p).read()
# draw.io's "Text is not SVG" footer
s = re.sub(r'<switch><g requiredFeatures="http://www.w3.org/TR/SVG11/feature#Extensibility"/><a [^>]*svg-export-text-problems.*?</switch>', '', s, flags=re.S)
# typst (usvg) does not understand CSS light-dark(): keep the light colour
s = re.sub(r'light-dark\(((?:[^(),]|\([^()]*\))+),\s*(?:[^()]|\([^()]*\))*\)', lambda m: m.group(1).strip(), s)
open(p, 'w').write(s)
PY
done
typst compile --root .. agile2.typ agile2.pdf
