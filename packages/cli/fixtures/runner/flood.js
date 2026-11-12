// Prints about 1 MB to each stream, ending with a marker, to test the output cap (keeps the tail).
const line = "0123456789abcdef".repeat(4) + "\n";
for (let i = 0; i < 16_000; i++) {
  process.stdout.write(line);
  process.stderr.write(line);
}
process.stdout.write("END-OF-STDOUT\n");
process.stderr.write("END-OF-STDERR\n");
