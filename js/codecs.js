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
