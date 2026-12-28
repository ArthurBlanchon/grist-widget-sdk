# sh old.sh <chromium|firefox|webkit>: everything about an older address in one engine: two widgets reloaded (90 times each in Chromium, 40 in the others), the cases, and the background tab (Chromium)
cd "$(dirname "$0")"; e=$1; V=$GRIST; { node make.mjs r2 gantt/0.7.0 '{"Title":"Objet","Start":"Debut","End":"Echeance","Group":"Pole","Sequence":"Equipe","Status":"Etat"}'; node make.mjs r3 kanban-board/0.9.0 '{"Title":"Objet","Status":"Etat","Notes":"Notes"}'
node --input-type=module -e 'const l = await import(process.cwd() + "/lib.mjs"); for (const [n, v] of [["r2", "0.7.0"], ["r3", "0.9.0"]]) { const d = l.docs.get()[n]; await l.change(d, { url: l.address(d.slug, v) }) } process.exit(0)'
for n in r2 r3; do if [ $e = chromium ]; then NO_ROUTE=1 node 4-reload.mjs $e $n 90; else node 4-reload.mjs $e $n 40; fi; done; } > out/old-reloads-$V-$e.log 2>&1
node old.mjs $e > out/old-$V-$e.log 2>&1; [ $e != chromium ] || node --no-warnings tab.mjs ot 20 > out/old-$V-tab.log 2>&1
