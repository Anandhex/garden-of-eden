cd ${0:a:h}
# a HOLD file lets a job started with PRIO=1 go in between the ones waiting in line
if [ -z "$PRIO" ]; then while [ -e HOLD ]; do sleep 2; done; fi
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup -P $1 -- $2 2>&1 | grep --line-buffered -E "Error|line|rror|^>>"
