run(){ a=(); for q in "$@"; do IFS='|' read -r o u w h t <<<"$q"; a+=("$o" "$u" "$w" "$h" "$t"); done; node shot.cjs "${a[@]}" 2>&1 | grep -v ERR_FAILED; }
