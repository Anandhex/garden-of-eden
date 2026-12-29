# round.sh "full:a:man step:b:smith again:c:guard": from the start, from the light model (game1), from the painting (game2), or only the last touches
cd ${0:a:h}; export REAL=1 EDEN_UNITY=${EDEN_UNITY:-${0:a:h}/../..}
for p in ${=1}; do a=(${(s.:.)p}); r=$a[2]; k=$a[3]; t=$SECONDS; from=1
case $a[1] in full) zsh b.sh rest_$r.py $k > game/$k.0.log 2>&1; grep -qE "Traceback|Error:" game/$k.0.log && { echo "FAILED $k 0"; continue; };; paint) from=2;; again) from=3;; esac
bad=; for i in 1 2 3; do [ $i -lt $from ] && continue
 if [ $i = 3 ]; then if [ $from = 3 ]; then python3 detail.py $k --again > game/$k.detail.log 2>&1 || bad=detail; else { python3 silk.py $k > game/$k.silk.log 2>&1 && python3 detail.py $k > game/$k.detail.log 2>&1; } || bad=detail; fi; [ -n "$bad" ] && break; fi
 zsh b.sh game$i.py $k > game/$k.$i.log 2>&1; grep -qE "Traceback|Error:" game/$k.$i.log && { bad=$i; break; }; done
[ -n "$bad" ] && { echo "FAILED $k $bad"; continue; }; REST=1 zsh b.sh game3.py $k > game/$k.rest.log 2>&1; echo "made $k $((SECONDS-t)) s"; done
