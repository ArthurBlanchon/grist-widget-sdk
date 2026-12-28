# check 4, alone: the Gantt reloaded in WebKit, at its address (rl) and saved in the document (ng, made by 3-engine.sh webkit), 100 times each; then 50 each with the machine's four cores busy
cd "$(dirname "$0")"; node make.mjs rl gantt '{"Title":"Objet","Start":"Debut","End":"Echeance","Group":"Pole","Sequence":"Equipe","Status":"Etat"}' > out/4-make.log 2>&1
for n in rl ng; do node 4-reload.mjs webkit $n 100 > out/4-$n.log 2>&1; done
P=; for i in 1 2 3 4; do node -e 'for (;;);' & P="$P $!"; done; for n in rl ng; do node 4-reload.mjs webkit $n 50 > out/4-$n-busy.log 2>&1; done; kill $P
