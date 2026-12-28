# sh part.sh <part>: one part, with its own documents ($SET), its Grist ($GRIST) and its port of the site; a line when it ends
cd "$(dirname "$0")"; P=$1; export SET=$P GRIST=23 SITE_PORT=8632; T=$(date +%s); L=
case $P in
update-*) SITE_PORT=8633; sh 1-update.sh ${P#*-}; L="1-${P#*-} 1-set-${P#*-}";;
gantt-*) SET=engine-${P#*-}; sh 3-engine.sh ${P#*-} ng; L="3-*-${P#*-}-*";;
g180) SET=update-g SITE_PORT=8633; sh 1-update.sh g g180; L="1-gg180 1-set-gg180";;
start) SITE_PORT=8634; { node make.mjs g180 gantt/0.18.0 '{"Title":"Objet","Start":"Debut","End":"Echeance","Group":"Pole","Sequence":"Equipe","Status":"Etat"}'; for e in webkit chromium firefox; do node drag-start.mjs $e new 40 60 80; done; } > out/6-start.log 2>&1; L=6-start;;
published) SITE_PORT=8634; sh 5-published.sh; L="5 5-set";;
hard-*) GRIST=$(echo $P | cut -d- -f2); sh 2-hard.sh ${P##*-}; L="2-${P#hard-}-*";;
engine-*) sh 3-engine.sh ${P#*-}; L="3-*-${P#*-}-*";;
old-*) GRIST=$(echo $P | cut -d- -f2); sh old.sh ${P##*-}; L="old-$GRIST-${P##*-} old-reloads-$GRIST-${P##*-}"; [ ${P##*-} = chromium ] && L="$L old-$GRIST-tab";;
reload) [ -f skip-reload ] && { rm skip-reload; echo "reload | not on this commit" | tee -a out/round.txt; exit; }; SET=engine-webkit; sh 4-reload.sh; L="4-*";; esac
N=$(date +%s); echo "$P | $(((N - T) / 60)) min $(((N - T) % 60)) s | $(node verdict.mjs $(for l in $L; do ls out/$l.log 2>/dev/null; done | sort -u))" | tee -a out/round.txt
