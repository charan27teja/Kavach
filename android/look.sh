#!/bin/sh
# Walks through every screen on the computer and says what failed.
sh "$(dirname "$0")/build.sh" --console=plain -q testDebugUnitTest 2>&1 | grep -E "^e: |tests completed" | cut -c1-300
python -X utf8 - "$(dirname "$0")" <<'P'
import glob,re,sys
n=bad=0
for f in glob.glob(sys.argv[1]+"/app/build/test-results/testDebugUnitTest/*.xml"):
    t=open(f,encoding="utf8").read(); n+=t.count("<testcase ")
    for m in re.finditer(r'<testcase name="([^"]+)"[^>]*>\s*<failure message="([^"]{0,300})[^>]*>([\s\S]{0,2500})',t):
        bad+=1; print("FAILED",m[1],"|",m[2]); [print("   ",l.strip()) for l in m[3].splitlines() if "org.kavach" in l][:4]
print(n-bad,"of",n,"passed")
P
