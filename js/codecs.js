/**
 * 核心纯前端二进制编码与格式转换工具模块。
 * 零外部依赖，可在浏览器与 Node.js 测试环境中直接运行。
 */

/**
 * 将单份 PNG 二进制数据封装为标准 Windows ICO 图标文件（支持 1~256px）。
 * @param {Uint8Array} pngBytes - 已编码好的 PNG 字节数组
 * @param {number} width - 图标宽度（像素，256 在 ICO 头中写为 0）
 * @param {number} height - 图标高度（像素，256 在 ICO 头中写为 0）
 * @returns {Uint8Array} 标准 ICO 文件字节流
 */
export function buildIcoFromPng(pngBytes, width, height) {
  const headerSize = 6;
  const entrySize = 16;
  const offset = headerSize + entrySize;
  const total = offset + pngBytes.length;

  const buffer = new ArrayBuffer(total);
  const view = new DataView(buffer);

  // ICONDIR 文件头
  view.setUint16(0, 0, true); // 保留位
  view.setUint16(2, 1, true); // 类型：1 = ICO
  view.setUint16(4, 1, true); // 图像数量：1

  // ICONDIRENTRY 目录项
  view.setUint8(6, width >= 256 ? 0 : width);
  view.setUint8(7, height >= 256 ? 0 : height);
  view.setUint8(8, 0); // 调色板颜色数
  view.setUint8(9, 0); // 保留位
  view.setUint16(10, 1, true); // 色彩平面数
  view.setUint16(12, 32, true); // 位深度：32-bit RGBA
  view.setUint32(14, pngBytes.length, true); // 数据长度
  view.setUint32(18, offset, true); // 数据偏移

  new Uint8Array(buffer, offset).set(pngBytes);
  return new Uint8Array(buffer);
}

/**
 * 将单帧 RGBA 像素数组编码为标准 GIF89a 静态图（支持透明通道与 Floyd-Steinberg 抖动）。
 * @param {Uint8ClampedArray | Uint8Array} rgba - 长度为 width * height * 4 的像素数据
 * @param {number} width - 图像宽度（1 ~ 65535）
 * @param {number} height - 图像高度（1 ~ 65535）
 * @returns {Uint8Array} 标准 GIF89a 字节流
 */
export function encodeGifFromRgba(rgba, width, height) {
  return encodeAnimatedGif([rgba], width, height, 0);
}

/**
 * 将多帧 RGBA 像素数组编码为标准 GIF89a 动态图（无限循环，支持透明与抖动）。
 * 零外部依赖，适用于视频抽帧转动态 GIF 或多图合成动图。
 * @param {(Uint8ClampedArray | Uint8Array)[]} frames - 帧数组，每帧长度为 width * height * 4
 * @param {number} width - 图像宽度（1 ~ 65535）
 * @param {number} height - 图像高度（1 ~ 65535）
 * @param {number} delayMs - 每帧间隔毫秒数（如 100ms 对应 10fps）
 * @returns {Uint8Array} 标准 GIF89a 字节流
 */
export function encodeAnimatedGif(frames, width, height, delayMs = 100) {
  if (!Array.isArray(frames) || frames.length === 0) {
    throw new Error("至少需要 1 帧图像数据");
  }
  if (width <= 0 || height <= 0) {
    throw new Error("无效的图像尺寸");
  }

  // 构建 256 色全局调色板：0..254 为 3-3-2 RGB 映射，255 保留为透明色
  const palette = new Uint8Array(256 * 3);
  for (let i = 0; i < 255; i++) {
    const r3 = (i >> 5) & 0x07;
    const g3 = (i >> 2) & 0x07;
    const b2 = i & 0x03;
    palette[i * 3] = Math.round((r3 * 255) / 7);
    palette[i * 3 + 1] = Math.round((g3 * 255) / 7);
    palette[i * 3 + 2] = Math.round((b2 * 255) / 3);
  }
  const transparentIdx = 255;
  const delayCs = frames.length > 1 ? Math.max(2, Math.round(delayMs / 10)) : 0;

  const out = [];
  const pushStr = (s) => {
    for (let i = 0; i < s.length; i++) out.push(s.charCodeAt(i));
  };
  const pushU16 = (v) => {
    out.push(v & 0xff, (v >> 8) & 0xff);
  };

  // Header + Logical Screen Descriptor
  pushStr("GIF89a");
  pushU16(width);
  pushU16(height);
  out.push(0xf7, 0x00, 0x00);

  // Global Color Table (768 bytes)
  for (let i = 0; i < palette.length; i++) out.push(palette[i]);

  // 多帧时写入 NETSCAPE2.0 无限循环扩展块
  if (frames.length > 1) {
    out.push(0x21, 0xff, 0x0b);
    pushStr("NETSCAPE2.0");
    out.push(0x03, 0x01, 0x00, 0x00, 0x00);
  }

  const pixelCount = width * height;
  for (const rgba of frames) {
    if (!rgba || rgba.length < pixelCount * 4) {
      throw new Error("无效的 RGBA 帧像素数据");
    }

    const work = new Float32Array(pixelCount * 3);
    const alphaMask = new Uint8Array(pixelCount);
    let hasTransparency = false;

    for (let p = 0; p < pixelCount; p++) {
      const o = p * 4;
      if (rgba[o + 3] < 128) {
        alphaMask[p] = 1;
        hasTransparency = true;
      } else {
        work[p * 3] = rgba[o];
        work[p * 3 + 1] = rgba[o + 1];
        work[p * 3 + 2] = rgba[o + 2];
      }
    }

    const indices = new Uint8Array(pixelCount);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const p = y * width + x;
        if (alphaMask[p]) {
          indices[p] = transparentIdx;
          continue;
        }
        const r = Math.max(0, Math.min(255, work[p * 3]));
        const g = Math.max(0, Math.min(255, work[p * 3 + 1]));
        const b = Math.max(0, Math.min(255, work[p * 3 + 2]));

        const r3 = Math.round((r * 7) / 255);
        const g3 = Math.round((g * 7) / 255);
        const b2 = Math.round((b * 3) / 255);
        let idx = (r3 << 5) | (g3 << 2) | b2;
        if (idx === transparentIdx) idx = 254;
        indices[p] = idx;

        const er = r - palette[idx * 3];
        const eg = g - palette[idx * 3 + 1];
        const eb = b - palette[idx * 3 + 2];

        const spread = (nx, ny, factor) => {
          if (nx >= 0 && nx < width && ny < height) {
            const np = ny * width + nx;
            if (!alphaMask[np]) {
              work[np * 3] += er * factor;
              work[np * 3 + 1] += eg * factor;
              work[np * 3 + 2] += eb * factor;
            }
          }
        };
        spread(x + 1, y, 7 / 16);
        spread(x - 1, y + 1, 3 / 16);
        spread(x, y + 1, 5 / 16);
        spread(x + 1, y + 1, 1 / 16);
      }
    }

    const lzwData = lzwEncodeGif(indices, 8);

    // Graphic Control Extension（帧延迟 + 透明索引）
    out.push(0x21, 0xf9, 0x04, hasTransparency ? 0x01 : 0x00);
    pushU16(delayCs);
    out.push(transparentIdx, 0x00);

    // Image Descriptor
    out.push(0x2c);
    pushU16(0);
    pushU16(0);
    pushU16(width);
    pushU16(height);
    out.push(0x00);

    // Image Data
    out.push(8);
    for (let offset = 0; offset < lzwData.length; offset += 255) {
      const chunkLen = Math.min(255, lzwData.length - offset);
      out.push(chunkLen);
      for (let j = 0; j < chunkLen; j++) out.push(lzwData[offset + j]);
    }
    out.push(0x00);
  }

  out.push(0x3b); // GIF Trailer
  return new Uint8Array(out);
}

/**
 * 标准 GIF LZW 压缩实现（支持 9~12 bit 可变位宽与字典满自动重置）。
 * @param {Uint8Array} indices - 像素调色板索引流
 * @param {number} minCodeSize - 最小编码位宽（256 色为 8）
 * @returns {Uint8Array} 压缩后的字节流
 */
function lzwEncodeGif(indices, minCodeSize) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  const bytes = [];
  let bitBuf = 0;
  let bitCount = 0;

  const emit = (code, size) => {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      bytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let dict = new Map();

  emit(clearCode, codeSize);
  let prefix = indices[0];

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
    } else {
      emit(prefix, codeSize);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > 1 << codeSize && codeSize < 12) {
          codeSize++;
        }
      } else {
        emit(clearCode, codeSize);
        dict = new Map();
        codeSize = minCodeSize + 1;
        nextCode = eoiCode + 1;
      }
      prefix = k;
    }
  }

  emit(prefix, codeSize);
  emit(eoiCode, codeSize);
  if (bitCount > 0) {
    bytes.push(bitBuf & 0xff);
  }
  return new Uint8Array(bytes);
}

/**
 * 将多声道浮点 PCM 音频采样编码为标准 16-bit PCM WAV 文件。
 * @param {Float32Array[]} channels - 各声道采样数组（范围 [-1, 1]）
 * @param {number} sampleRate - 采样率（如 44100 / 48000）
 * @returns {Uint8Array} 标准 WAV 文件字节流
 */
export function encodeWavFromPcm(channels, sampleRate) {
  const numChannels = channels.length;
  if (numChannels === 0) {
    throw new Error("至少需要 1 个声道数据");
  }
  const numFrames = channels[0].length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const byteRate = sampleRate * blockAlign;
  const dataSize = numFrames * blockAlign;

  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  writeAscii(view, 0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeAscii(view, 8, "WAVE");
  writeAscii(view, 12, "fmt ");
  view.setUint32(16, 16, true); // PCM fmt chunk 长度
  view.setUint16(20, 1, true); // 音频格式：1 = PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 位深度：16-bit
  writeAscii(view, 36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, channels[ch][i] || 0));
      const int16 = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
      view.setInt16(offset, Math.round(int16), true);
      offset += 2;
    }
  }

  return new Uint8Array(buffer);
}

/**
 * 将 JSON 对象数组转换为标准 CSV 文本（自动处理逗号、引号和换行转义）。
 * @param {string} jsonText - JSON 字符串（需为对象数组或单个对象）
 * @returns {string} CSV 文本
 */
export function jsonToCsv(jsonText) {
  const parsed = JSON.parse(jsonText);
  const rows = Array.isArray(parsed) ? parsed : [parsed];
  if (rows.length === 0) return "";

  const headers = [];
  const headerSet = new Set();
  for (const row of rows) {
    if (row && typeof row === "object" && !Array.isArray(row)) {
      for (const key of Object.keys(row)) {
        if (!headerSet.has(key)) {
          headerSet.add(key);
          headers.push(key);
        }
      }
    }
  }
  if (headers.length === 0) {
    throw new Error("JSON 需为包含键值字段的对象或对象数组");
  }

  const escapeCell = (val) => {
    if (val === null || val === undefined) return "";
    const str = typeof val === "object" ? JSON.stringify(val) : String(val);
    if (/[",\r\n]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [headers.map(escapeCell).join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCell(row ? row[h] : "")).join(","));
  }
  return lines.join("\n");
}

/**
 * 将简单标准 CSV 文本解析为格式化 JSON 数组字符串。
 * @param {string} csvText - CSV 文本
 * @returns {string} 格式化 JSON 字符串
 */
export function csvToJson(csvText) {
  const rows = parseCsvRows(csvText.trim());
  if (rows.length < 2) {
    throw new Error("CSV 至少需要包含表头行与一行数据");
  }
  const headers = rows[0];
  const result = rows.slice(1).map((cols) => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = cols[i] !== undefined ? cols[i] : "";
    });
    return obj;
  });
  return JSON.stringify(result, null, 2);
}

/**
 * 格式化文件体积为人类可读字符串。
 * @param {number} bytes - 字节数
 * @returns {string}
 */
export function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let idx = 0;
  while (value >= 1024 && idx < units.length - 1) {
    value /= 1024;
    idx++;
  }
  return `${value.toFixed(2)} ${units[idx]}`;
}

/**
 * 替换文件扩展名，保留原主文件名。
 * @param {string} filename - 原文件名
 * @param {string} newExt - 目标扩展名（不含点号）
 * @returns {string}
 */
export function replaceExtension(filename, newExt) {
  const cleanExt = newExt.replace(/^\.+/, "");
  const dot = filename.lastIndexOf(".");
  const base = dot > 0 ? filename.slice(0, dot) : filename;
  return `${base}.${cleanExt}`;
}

/**
 * 计算标准 IEEE 802.3 CRC-32 校验值（用于 ZIP 文件封装）。
 * @param {Uint8Array} bytes
 * @returns {number} 无符号 32 位 CRC32
 */
const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

/**
 * 零依赖标准 ZIP 打包器（Store 无压缩模式，适用于 PNG/JPG/WebP/GIF/PDF 等已压缩文件批量导出）。
 * @param {Array<{name: string, data: Uint8Array}>} entries - 文件条目数组
 * @returns {Uint8Array} 标准 ZIP 字节流
 */
export function buildZipArchive(entries) {
  const encoder = new TextEncoder();
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encoder.encode(entry.name);
    const data = entry.data instanceof Uint8Array ? entry.data : new Uint8Array(entry.data);
    const crc = crc32(data);

    // Local File Header (30 bytes + filename)
    const localHeader = new ArrayBuffer(30 + nameBytes.length);
    const lv = new DataView(localHeader);
    lv.setUint32(0, 0x04034b50, true); // PK\x03\x04
    lv.setUint16(4, 20, true); // version needed: 2.0
    lv.setUint16(6, 0x0800, true); // UTF-8 filename flag
    lv.setUint16(8, 0, true); // compression: 0 = Store
    lv.setUint16(10, 0, true); // mod time
    lv.setUint16(12, 0, true); // mod date
    lv.setUint32(14, crc, true);
    lv.setUint32(18, data.length, true);
    lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameBytes.length, true);
    lv.setUint16(28, 0, true); // extra length
    new Uint8Array(localHeader, 30).set(nameBytes);

    // Central Directory Header (46 bytes + filename)
    const centralHeader = new ArrayBuffer(46 + nameBytes.length);
    const cv = new DataView(centralHeader);
    cv.setUint32(0, 0x02014b50, true); // PK\x01\x02
    cv.setUint16(4, 20, true); // version made by
    cv.setUint16(6, 20, true); // version needed
    cv.setUint16(8, 0x0800, true); // UTF-8 flag
    cv.setUint16(10, 0, true); // Store
    cv.setUint16(12, 0, true);
    cv.setUint16(14, 0, true);
    cv.setUint32(16, crc, true);
    cv.setUint32(20, data.length, true);
    cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameBytes.length, true);
    cv.setUint16(30, 0, true);
    cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true);
    cv.setUint16(36, 0, true);
    cv.setUint32(38, 0, true);
    cv.setUint32(42, offset, true);
    new Uint8Array(centralHeader, 46).set(nameBytes);

    localParts.push(new Uint8Array(localHeader), data);
    centralParts.push(new Uint8Array(centralHeader));
    offset += 30 + nameBytes.length + data.length;
  }

  const centralSize = centralParts.reduce((sum, p) => sum + p.length, 0);
  const eocd = new ArrayBuffer(22);
  const ev = new DataView(eocd);
  ev.setUint32(0, 0x06054b50, true); // PK\x05\x06
  ev.setUint16(4, 0, true);
  ev.setUint16(6, 0, true);
  ev.setUint16(8, entries.length, true);
  ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true);
  ev.setUint32(16, offset, true);
  ev.setUint16(20, 0, true);

  const totalSize = offset + centralSize + 22;
  const result = new Uint8Array(totalSize);
  let pos = 0;
  for (const part of localParts) {
    result.set(part, pos);
    pos += part.length;
  }
  for (const part of centralParts) {
    result.set(part, pos);
    pos += part.length;
  }
  result.set(new Uint8Array(eocd), pos);
  return result;
}

/**
 * 解析 PDF 页码提取表达式（1-based，如 "1-3, 5, 8-9"）为去重有序的 0-based 索引数组。
 * @param {string} spec - 页码表达式
 * @param {number} totalPages - PDF 总页数
 * @returns {number[]} 0-based 页码索引数组
 */
export function parsePageRanges(spec, totalPages) {
  if (!Number.isInteger(totalPages) || totalPages <= 0) {
    throw new Error("无效的 PDF 总页数");
  }
  const cleaned = String(spec || "").trim();
  if (!cleaned) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }

  const indices = [];
  const seen = new Set();
  const tokens = cleaned.split(/[,，\s]+/).filter(Boolean);

  for (const token of tokens) {
    if (token.includes("-")) {
      const [rawStart, rawEnd] = token.split("-");
      const start = Number(rawStart);
      const end = Number(rawEnd);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < 1) {
        throw new Error(`无效页码区间：${token}`);
      }
      const lo = Math.min(start, end);
      const hi = Math.min(totalPages, Math.max(start, end));
      for (let p = lo; p <= hi; p++) {
        if (!seen.has(p - 1)) {
          seen.add(p - 1);
          indices.push(p - 1);
        }
      }
    } else {
      const p = Number(token);
      if (!Number.isInteger(p) || p < 1 || p > totalPages) {
        throw new Error(`页码超出范围（1~${totalPages}）：${token}`);
      }
      if (!seen.has(p - 1)) {
        seen.add(p - 1);
        indices.push(p - 1);
      }
    }
  }

  if (indices.length === 0) {
    throw new Error("未匹配到任何有效页码");
  }
  return indices;
}

function writeAscii(view, offset, str) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function parseCsvRows(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(cell);
      cell = "";
    } else if (ch === "\r" && text[i + 1] === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
      i++;
    } else if (ch === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  rows.push(row);
  return rows;
}
