# people.sh "a:man b:smith ...": every step for each, one after another
cd ${0:a:h}; export REAL=1 EDEN_UNITY=${EDEN_UNITY:-${0:a:h}/../..}
for p in ${=1}; do r=${p%%:*}; k=${p##*:}; t=$SECONDS; zsh b.sh rest_$r.py $k > game/$k.0.log 2>&1; if grep -qE "Traceback|Error:" game/$k.0.log; then echo "FAILED $k rest"; continue; fi
zsh one.sh $k > game/$k.one.log 2>&1 && { REST=1 zsh b.sh game3.py $k > game/$k.rest.log 2>&1; echo "made $k $((SECONDS-t)) s"; } || tail -3 game/$k.one.log; done
