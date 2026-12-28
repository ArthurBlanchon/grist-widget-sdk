# sh 1-update.sh <k|g|c> [document…]: check 1 for one widget: a document per published version, each made and set up with it, then brought to this build
cd "$(dirname "$0")"; W=$1
K1='{"Title":"Objet","Status":"Etat","Notes":"Notes"}'; K2='{"Title":"Objet","Status":"Etat","Notes":"Notes","Position":"Rang","Fields":["Equipe","Montant"],"Due":"Echeance","Color":"Pole"}'; K3='{"Title":"Objet","Status":"Statut","Notes":"Notes","Position":"Rang","Fields":["Equipe","Montant"],"Due":"Echeance","Color":"Equipe","Lane":"Pole"}'; K4='{"Title":"Objet","Status":"Etat","Notes":"Notes","Position":"Rang","Fields":["Equipe","Montant","Urgent"],"Due":"Echeance","Lane":"Pole"}'
GG='{"Title":"Objet","Start":"Debut","End":"Echeance","Group":"Pole","Sequence":"Equipe","Status":"Etat"}'; C='{"Label":"Pole","Values":["Montant","Depense"]}'
{ case $W in
k) node make.mjs k010 kanban-board/0.1.0 "$K1"; node make.mjs k090 kanban-board/0.9.0 "$K2"; node make.mjs k150 kanban-board/0.15.0 "$K3"; node make.mjs k170 kanban-board/0.17.0 "$K4"; node make.mjs k180 kanban-board/0.18.0 "$K4";;
g) for v in 010/0.1.0 040/0.4.0 070/0.7.0 080/0.8.0 180/0.18.0; do node make.mjs g${v%%/*} gantt/${v##*/} "$GG"; done;;
c) node make.mjs c010 chart-builder/0.1.0 "$C"; node make.mjs c035 chart-builder/0.3.5 "$C"; node make.mjs c052 chart-builder/0.5.2 "$C" "read table"; node make.mjs c180 chart-builder/0.18.0 "$C" "read table";; esac; } > out/1-docs-$W$2.log 2>&1
case $W in k) S="k010 k090 k150 k170 k180"; A=$S;; g) S="g040 g070 g080 g180"; A="g010 $S";; c) S="c010 c035 c052 c180"; A=$S;; esac
[ -z "$2" ] || { S=$2; A=$2; }
node set.mjs $S > out/1-set-$W$2.log 2>&1; node 1-update.mjs $A > out/1-$W$2.log 2>&1
