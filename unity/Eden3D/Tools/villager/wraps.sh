# wraps.sh ["wool_m fur_f ..."]: the clothes for the seasons cut and painted (all ten when none are named), then fitted to everyone who has a game/<k>_rest.npz
cd ${0:a:h}; export REAL=1 EDEN_UNITY=${EDEN_UNITY:-${0:a:h}/../..}
for g in ${=1:-wool_m wool_f fur_m fur_f cloak_m cloak_f hood_m hood_f hooddown_m hooddown_f}; do t=$SECONDS
 for s in wraps wrapbake; do for go in 1 2; do zsh b.sh $s.py $g > game/w_$g.$s.log 2>&1; grep -qE "^>> .*done" game/w_$g.$s.log && ! grep -qE "Traceback|Error:" game/w_$g.$s.log && break; [ $go = 2 ] && { echo "FAILED $g $s"; continue 3; }; done; done; echo "made $g $((SECONDS-t)) s"; done
python3 wrapfit.py > game/wrapfit.log 2>&1 && echo "made fit" || { echo "FAILED fit"; tail -3 game/wrapfit.log; }
