import assert from "node:assert/strict";
import test from "node:test";
import {
  buildIcoFromPng,
  csvToJson,
  encodeGifFromRgba,
  encodeWavFromPcm,
  formatBytes,
  jsonToCsv,
  replaceExtension,
} from "../js/codecs.js";

test("buildIcoFromPng generates valid ICO header wrapping PNG payload", () => {
  const fakePng = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4]);
  const ico = buildIcoFromPng(fakePng, 64, 64);
  const view = new DataView(ico.buffer);

  assert.equal(ico.length, 22 + fakePng.length);
  assert.equal(view.getUint16(0, true), 0);
  assert.equal(view.getUint16(2, true), 1);
  assert.equal(view.getUint16(4, true), 1);
  assert.equal(view.getUint8(6), 64);
  assert.equal(view.getUint8(7), 64);
  assert.equal(view.getUint32(14, true), fakePng.length);
  assert.equal(view.getUint32(18, true), 22);
});

test("encodeGifFromRgba generates valid GIF89a binary with header and trailer", () => {
  const w = 4;
  const h = 4;
  const rgba = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    rgba[i * 4] = i % 2 === 0 ? 255 : 0;
    rgba[i * 4 + 1] = 128;
    rgba[i * 4 + 2] = 64;
    rgba[i * 4 + 3] = i === 0 ? 0 : 255; // 测试透明像素
  }
  const gif = encodeGifFromRgba(rgba, w, h);
  const view = new DataView(gif.buffer);

  assert.equal(String.fromCharCode(...gif.slice(0, 6)), "GIF89a");
  assert.equal(view.getUint16(6, true), w);
  assert.equal(view.getUint16(8, true), h);
  assert.equal(gif[gif.length - 1], 0x3b); // Trailer
});

test("encodeWavFromPcm writes valid RIFF/WAVE header and 16-bit PCM samples", () => {
  const left = new Float32Array([0, 0.5, -0.5, 1.0]);
  const right = new Float32Array([0, -0.5, 0.5, -1.0]);
  const wav = encodeWavFromPcm([left, right], 44100);
  const view = new DataView(wav.buffer);

  assert.equal(String.fromCharCode(...wav.slice(0, 4)), "RIFF");
  assert.equal(String.fromCharCode(...wav.slice(8, 12)), "WAVE");
  assert.equal(view.getUint16(22, true), 2);
  assert.equal(view.getUint32(24, true), 44100);
  assert.equal(wav.length, 44 + 4 * 2 * 2);
});

test("jsonToCsv and csvToJson roundtrip with escaping", () => {
  const input = JSON.stringify([
    { name: "Alice, Jr.", note: 'Say "Hi"' },
    { name: "Bob", note: "OK" },
  ]);
  const csv = jsonToCsv(input);
  assert.equal(csv, 'name,note\n"Alice, Jr.","Say ""Hi"""\nBob,OK');

  const roundtrip = JSON.parse(csvToJson(csv));
  assert.deepEqual(roundtrip, [
    { name: "Alice, Jr.", note: 'Say "Hi"' },
    { name: "Bob", note: "OK" },
  ]);
});

test("formatBytes and replaceExtension handle edge cases", () => {
  assert.equal(formatBytes(512), "512 B");
  assert.equal(formatBytes(1536), "1.50 KB");
  assert.equal(replaceExtension("photo.final.png", "webp"), "photo.final.webp");
  assert.equal(replaceExtension("README", ".jpg"), "README.jpg");
});
