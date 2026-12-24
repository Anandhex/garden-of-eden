. ./run.sh
G="set=man_a.1,woman_b.2,guard.0,woman_a.3,elder.1,man_b.2,child.4"; B="beasts=bear:-1.5:-3.6:.6:1,horse:1.35:-3.4:-.75:.9,griffon:.1:-7:.3:1"
J=(); K=()
for s in 0 a b c; do J+=("${s}_g.png|index.html?shot=600&dist=1.2&pitch=.05&yaw=0&clear=7&$G&style=$s|1600|1000|20" "${s}_b.png|index.html?shot=600&nome=1&clear=9&dist=1.2&pitch=.05&yaw=0&$B&style=$s|800|560|20")
K+=("${s}_p.png|index.html?shot=500&c=woman_b.2&style=$s&yaw=.45&cd=.8|800|560|20" "${s}_q.png|index.html?shot=500&c=man_a.3&style=$s&yaw=-.4&cd=.8|800|560|20"); done
run "${J[@]}" & run "${K[@]}" & wait
