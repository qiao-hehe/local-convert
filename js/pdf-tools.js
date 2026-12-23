/**
 * PDF 本地工具箱模块（按需动态加载 pdf-lib 与 pdf.js，零首屏负担）：
 * - 多图转 PDF
 * - 多份 PDF 合并
 * - PDF 按页码区间拆分提取
 * - PDF 渲染为高清长图 PNG
 */

import { parsePageRanges } from "./codecs.js";

const PDFLIB_ESM = "https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/+esm";
const PDFJS_ESM = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.6.82/build/pdf.min.mjs";
const PDFJS_WORKER = "https://cdn.jsdelivr.net/npm/pdfjs-dist@4.6.82/build/pdf.worker.min.mjs";

let pdfLibPromise = null;
let pdfJsPromise = null;

async function getPdfLib() {
  if (!pdfLibPromise) {
    pdfLibPromise = import(PDFLIB_ESM);
  }
  return pdfLibPromise;
}

async function getPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = import(PDFJS_ESM).then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      return mod;
    });
  }
  return pdfJsPromise;
}

/**
 * 将多张图片按顺序合成一份 PDF（自动将 WebP/GIF 等转 PNG 后嵌入，保持清晰度）。
 * @param {File[]} files
 * @returns {Promise<Blob>}
 */
export async function imagesToPdf(files) {
  const { PDFDocument } = await getPdfLib();
  const pdfDoc = await PDFDocument.create();

  for (const file of files) {
    let embedded;
    if (file.type === "image/jpeg" || file.type === "image/jpg") {
      embedded = await pdfDoc.embedJpg(await file.arrayBuffer());
    } else if (file.type === "image/png") {
      embedded = await pdfDoc.embedPng(await file.arrayBuffer());
    } else {
      // 其他格式先经 Canvas 转成标准 PNG 再嵌入
      const bmp = await createImageBitmap(file);
      const c = document.createElement("canvas");
      c.width = bmp.width;
      c.height = bmp.height;
      c.getContext("2d").drawImage(bmp, 0, 0);
      bmp.close();
      const pngBlob = await new Promise((r) => c.toBlob(r, "image/png"));
      embedded = await pdfDoc.embedPng(await pngBlob.arrayBuffer());
    }

    const page = pdfDoc.addPage([embedded.width, embedded.height]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: embedded.width,
      height: embedded.height,
    });
  }

  const bytes = await pdfDoc.save();
  return new Blob([bytes], { type: "application/pdf" });
}

/**
 * 合并多份 PDF 为单个 PDF 文件。
 * @param {File[]} files
 * @returns {Promise<Blob>}
 */
export async function mergePdfs(files) {
  const { PDFDocument } = await getPdfLib();
  const merged = await PDFDocument.create();

  for (const file of files) {
    const src = await PDFDocument.load(await file.arrayBuffer());
    const pages = await merged.copyPages(src, src.getPageIndices());
    for (const p of pages) merged.addPage(p);
  }

  const bytes = await merged.save();
  return new Blob([bytes], { type: "application/pdf" });
}

/**
 * 按页码表达式（如 "1-3, 5"）从单份 PDF 中拆分提取页面并导出新 PDF。
 * @param {File} file
 * @param {string} rangeSpec
 * @returns {Promise<{blob: Blob, count: number}>}
 */
export async function splitPdf(file, rangeSpec) {
  const { PDFDocument } = await getPdfLib();
  const src = await PDFDocument.load(await file.arrayBuffer());
  const indices = parsePageRanges(rangeSpec, src.getPageCount());

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, indices);
  for (const p of copied) out.addPage(p);

  const bytes = await out.save();
  return { blob: new Blob([bytes], { type: "application/pdf" }), count: indices.length };
}

/**
 * 将 PDF 指定页码（或全部页面）渲染并垂直拼接为一张高清 PNG 长图。
 * @param {File} file
 * @param {string} rangeSpec
 * @param {(msg: string) => void} onProgress
 * @returns {Promise<{blob: Blob, width: number, height: number, count: number}>}
 */
export async function pdfToLongPng(file, rangeSpec, onProgress = () => {}) {
  const pdfjs = await getPdfJs();
  const data = new Uint8Array(await file.arrayBuffer());
  const doc = await pdfjs.getDocument({ data }).promise;
  const indices = parsePageRanges(rangeSpec, doc.numPages);

  const scale = 1.6;
  const canvases = [];
  let maxW = 0;
  let totalH = 0;

  for (let i = 0; i < indices.length; i++) {
    const pageNum = indices[i] + 1;
    onProgress(`正在渲染第 ${pageNum} 页 (${i + 1}/${indices.length})...`);
    const page = await doc.getPage(pageNum);
    const viewport = page.getViewport({ scale });
    const c = document.createElement("canvas");
    c.width = Math.round(viewport.width);
    c.height = Math.round(viewport.height);
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport }).promise;
    canvases.push(c);
    maxW = Math.max(maxW, c.width);
    totalH += c.height;
  }

  onProgress("正在拼接为高清长图 PNG...");
  const merged = document.createElement("canvas");
  merged.width = maxW;
  merged.height = totalH;
  const mctx = merged.getContext("2d");
  mctx.fillStyle = "#ffffff";
  mctx.fillRect(0, 0, maxW, totalH);

  let y = 0;
  for (const c of canvases) {
    mctx.drawImage(c, Math.round((maxW - c.width) / 2), y);
    y += c.height;
  }

  const blob = await new Promise((resolve) => merged.toBlob(resolve, "image/png"));
  return { blob, width: maxW, height: totalH, count: canvases.length };
}
