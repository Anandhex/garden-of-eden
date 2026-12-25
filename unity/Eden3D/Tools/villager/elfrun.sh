cd /private/tmp/claude-501/s/218368021492/scratchpad/hero; export PRIO=1; touch HOLD
bad(){ for k in elfman elfwoman; do grep -q Traceback game/$k.$1.log && { echo "FAILED $k step $1"; exit 1; }; done; }
for k in elfman elfwoman; do zsh b.sh game1.py $k > game/$k.1.log 2>&1 & done; wait; bad 1
for k in elfman elfwoman; do zsh b.sh game2.py $k > game/$k.2.log 2>&1; done; bad 2
for k in elfman elfwoman; do python3 silk.py $k > game/$k.silk.log 2>&1 || { echo "FAILED $k silk"; exit 1; }; done
for k in elfman elfwoman; do zsh b.sh game3.py $k > game/$k.3.log 2>&1 & done; wait; bad 3
zsh shot4.sh n_man "8,1.5,1.05,1.74,.75;hero_elf_man:Idle:0" n_woman "8,1.5,1.05,1.62,.75;hero_elf_woman:Idle:0" n_man3 "40,1.5,1.05,1.74,.75;hero_elf_man:Idle:0" n_woman3 "-35,1.5,1.05,1.62,.75;hero_elf_woman:Idle:0"
touch HOLD; echo ok
