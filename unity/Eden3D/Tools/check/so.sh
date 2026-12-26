#!/bin/bash
# so.sh OUT "spot|parts|yaw|metres[|more cmds]" ...: each scene by itself on open ground
out=$1; shift; c=(); i=0; ns=()
for s in "$@"; do IFS='|' read -r sp pt yw m ex <<< "$s"; i=$((i+1)); c+=(bring=$sp solo=${F:-scenes.json}=$pt spot=$sp=$yw=$m $ex t=.3 shot=p$i); ns+=(p$i); done
dotnet bin/out/fake.dll $RS shots offline hour=${H:-11} t=.6 pitch=${PI:-.4} dist=${D:-6} "${c[@]}" | grep -E "no |EXC|ERR|errors [1-9]|Excep"
for n in "${ns[@]}"; do ./go.sh $n >/dev/null; done
python3 -c "
from PIL import Image
n=$i
o=Image.new('RGB',(1920,600*((n+1)//2)))
for i in range(n):o.paste(Image.open(f'shots/p{i+1}.jpg').resize((960,600)),(i%2*960,i//2*600))
o.save('$out.jpg',quality=80)"
