// Decode directly into the destination buffer to bound startup memory for weights.
function b64_to_uint8array(str) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const padding = str.endsWith("==") ? 2 : str.endsWith("=") ? 1 : 0;
  const bytes = new Uint8Array(str.length / 4 * 3 - padding);
  let offset = 0;
  for (let i = 0; i < str.length; i += 4) {
    const bits = (alphabet.indexOf(str[i]) << 18) |
                 (alphabet.indexOf(str[i + 1]) << 12) |
                 ((alphabet.indexOf(str[i + 2]) & 63) << 6) |
                 (alphabet.indexOf(str[i + 3]) & 63);
    bytes[offset++] = bits >> 16;
    if (offset < bytes.length) bytes[offset++] = bits >> 8;
    if (offset < bytes.length) bytes[offset++] = bits;
  }
  return bytes;
}

var embedded_files = __files_data__;
for (let filename in embedded_files) {
  embedded_files[filename] = pako.inflate(b64_to_uint8array(embedded_files[filename]));
}