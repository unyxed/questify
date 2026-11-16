# Appends to the file named by HEARTBEAT every 50 ms, then hangs. A runner that kills only the
# direct child leaves the appender writing (a background job of the shell).
(while :; do echo x >> "$HEARTBEAT"; sleep 0.05; done) &
wait
