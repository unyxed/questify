# Prints about 1 MB to each stream, ending with a marker, to test the output cap (keeps the tail).
yes "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" | head -c 1000000
yes "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef" | head -c 1000000 >&2
echo "END-OF-STDOUT"
echo "END-OF-STDERR" >&2
