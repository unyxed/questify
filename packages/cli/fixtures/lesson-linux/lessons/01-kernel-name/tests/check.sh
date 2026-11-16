# The lesson's visible test: POSIX sh, needs the Linux kernel (a Linux-only fixture lesson).
results="$1"
kernel=$(uname -s)
answer=$(tr -d '[:space:]' < answer.txt)
if [ "$kernel" = "$answer" ]; then
  printf '<?xml version="1.0"?><testsuites><testsuite name="kernel"><testcase classname="visible.kernel" name="answer is the kernel name" time="0.001"/></testsuite></testsuites>' > "$results"
  exit 0
fi
printf '<?xml version="1.0"?><testsuites><testsuite name="kernel"><testcase classname="visible.kernel" name="answer is the kernel name" time="0.001"><failure message="uname -s says %s, not %s"/></testcase></testsuite></testsuites>' "$kernel" "$answer" > "$results"
exit 1
