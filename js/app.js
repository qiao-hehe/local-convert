/**
 * LocalConvert v1.0 旗舰版主交互逻辑：
 * 1. 图片工具箱：批量转换（PNG/JPG/WebP/GIF/ICO）、文字水印、多图拼长图、一键打包 ZIP
 * 2. PDF 工具箱：图片转 PDF、PDF 合并、按页码拆分提取、PDF 导出高清长图
 * 3. 音视频工具：视频转动态 GIF、提取无损 WAV、抽帧、转 WebM + 单线程 FFmpeg.wasm（MP4 压缩/MP3/去声/裁剪）
 * 4. 开发者数据：JSON <-> CSV、Base64 编解码
 * 5. 全局体验：中英双语切换、深浅色主题、PWA 离线安装
 */

import {
  buildIcoFromPng,
  buildZipArchive,
  csvToJson,
  encodeAnimatedGif,
  encodeGifFromRgba,
  encodeWavFromPcm,
  formatBytes,
  jsonToCsv,
  replaceExtension,
} from "./codecs.js";
import { runFfmpegTask } from "./ffmpeg-tools.js";
import { applyLanguage } from "./i18n.js";
import { imagesToPdf, mergePdfs, pdfToLongPng, splitPdf } from "./pdf-tools.js";

// ==================== 主题、双语与 PWA ====================

const themeBtn = document.getElementById("btnTheme");
const langBtn = document.getElementById("btnLang");
const pwaBtn = document.getElementById("btnInstallPwa");

let currentLang = applyLanguage(localStorage.getItem("lc_lang") || "zh");
langBtn.textContent = currentLang === "zh" ? "EN" : "中文";

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("lc_theme", theme);
  themeBtn.textContent =
    currentLang === "en"
      ? theme === "light" ? "Dark" : "Light"
      : theme === "light" ? "深色模式" : "浅色模式";
}
applyTheme(localStorage.getItem("lc_theme") || "dark");

themeBtn.addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme");
  applyTheme(cur === "light" ? "dark" : "light");
});

langBtn.addEventListener("click", () => {
  currentLang = applyLanguage(currentLang === "zh" ? "en" : "zh");
  langBtn.textContent = currentLang === "zh" ? "EN" : "中文";
  applyTheme(document.documentElement.getAttribute("data-theme"));
});

let deferredPwaPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPwaPrompt = e;
  pwaBtn.style.display = "inline-block";
});
pwaBtn.addEventListener("click", async () => {
  if (!deferredPwaPrompt) return;
  deferredPwaPrompt.prompt();
  await deferredPwaPrompt.userChoice;
  deferredPwaPrompt = null;
  pwaBtn.style.display = "none";
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  });
}

document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".view").forEach((v) => v.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`view-${btn.dataset.tab}`).classList.add("active");
  });
});

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// ==================== 1. 图片工具箱（转换 / 水印 / 拼长图 / ZIP） ====================

const imgState = { items: [] };
const imgDrop = document.getElementById("imgDropzone");
const imgInput = document.getElementById("imgInput");
const imgList = document.getElementById("imgList");
const imgFormat = document.getElementById("imgFormat");
const imgQuality = document.getElementById("imgQuality");
const imgQualityVal = document.getElementById("imgQualityVal");
const imgMaxWidth = document.getElementById("imgMaxWidth");
const imgWatermark = document.getElementById("imgWatermark");
const btnConvertImgs = document.getElementById("btnConvertImgs");
const btnZipAll = document.getElementById("btnZipAll");
const btnStitchLong = document.getElementById("btnStitchLong");
const btnClearImgs = document.getElementById("btnClearImgs");

imgQuality.addEventListener("input", () => {
  imgQualityVal.textContent = `${Math.round(Number(imgQuality.value) * 100)}%`;
});

function addImageFiles(fileList) {
  const files = Array.from(fileList).filter((f) => f.type.startsWith("image/"));
  for (const file of files) {
    imgState.items.push({
      id: crypto.randomUUID ? crypto.randomUUID() : String(Math.random()),
      file,
      previewUrl: URL.createObjectURL(file),
      outputBlob: null,
      outputName: "",
      status: "待转换",
    });
  }
  renderImageList();
}

function renderImageList() {
  imgList.innerHTML = "";
  const hasItems = imgState.items.length > 0;
  const convertedCount = imgState.items.filter((x) => x.outputBlob).length;
  btnConvertImgs.disabled = !hasItems;
  btnZipAll.disabled = convertedCount === 0;
  btnStitchLong.disabled = imgState.items.length < 2;

  for (const item of imgState.items) {
    const row = document.createElement("div");
    row.className = "file-item";

    let infoHtml = `原大小：${formatBytes(item.file.size)} · ${item.status}`;
    if (item.outputBlob) {
      const ratio = ((item.outputBlob.size - item.file.size) / item.file.size) * 100;
      const sign = ratio <= 0 ? "" : "+";
      infoHtml = `${formatBytes(item.file.size)} → <strong>${formatBytes(item.outputBlob.size)}</strong> <span class="delta-good">(${sign}${ratio.toFixed(1)}%)</span>`;
    }

    row.innerHTML = `
      <div class="file-left">
        <img class="thumb" src="${item.previewUrl}" alt="preview" />
        <div class="file-meta">
          <div class="file-name"></div>
          <div class="file-info">${infoHtml}</div>
        </div>
      </div>
      <div class="btn-row" style="margin-top:0;">
        ${item.outputBlob ? `<button class="btn" data-act="dl" style="padding:7px 12px;font-size:12.5px;">下载</button>` : ""}
        <button class="btn secondary" data-act="rm" style="padding:7px 10px;font-size:12.5px;">移除</button>
      </div>
    `;
    row.querySelector(".file-name").textContent = item.outputName || item.file.name;
    const dlBtn = row.querySelector('[data-act="dl"]');
    if (dlBtn) dlBtn.onclick = () => downloadBlob(item.outputBlob, item.outputName);
    row.querySelector('[data-act="rm"]').onclick = () => {
      URL.revokeObjectURL(item.previewUrl);
      imgState.items = imgState.items.filter((x) => x.id !== item.id);
      renderImageList();
    };
    imgList.appendChild(row);
  }
}

function drawWatermark(ctx, w, h, text) {
  if (!text) return;
  const fontSize = Math.max(14, Math.round(Math.min(w, h) * 0.042));
  ctx.save();
  ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
  ctx.strokeStyle = "rgba(0, 0, 0, 0.35)";
  ctx.lineWidth = Math.max(1, Math.round(fontSize * 0.08));
  ctx.textAlign = "right";
  ctx.textBaseline = "bottom";
  const pad = Math.round(fontSize * 0.7);
  ctx.strokeText(text, w - pad, h - pad);
  ctx.fillText(text, w - pad, h - pad);
  ctx.restore();
}

async function convertSingleImage(file, targetFmt, quality, maxWidth, watermarkText) {
  const bitmap = await createImageBitmap(file);
  let w = bitmap.width;
  let h = bitmap.height;

  if (targetFmt === "ico") {
    const size = maxWidth > 0 && maxWidth <= 256 ? maxWidth : 64;
    w = size;
    h = size;
  } else if (maxWidth > 0 && w > maxWidth) {
    h = Math.round((h * maxWidth) / w);
    w = maxWidth;
  }

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  if (targetFmt === "jpeg") {
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  drawWatermark(ctx, w, h, watermarkText);

  if (targetFmt === "ico") {
    const pngBlob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());
    const icoBytes = buildIcoFromPng(pngBytes, w, h);
    return new Blob([icoBytes], { type: "image/x-icon" });
  }

  if (targetFmt === "gif") {
    const imgData = ctx.getImageData(0, 0, w, h);
    const gifBytes = encodeGifFromRgba(imgData.data, w, h);
    return new Blob([gifBytes], { type: "image/gif" });
  }

  const mime = targetFmt === "jpeg" ? "image/jpeg" : `image/${targetFmt}`;
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error(`当前浏览器不支持导出 ${targetFmt}`))),
      mime,
      quality
    );
  });
}

btnConvertImgs.addEventListener("click", async () => {
  const fmt = imgFormat.value;
  const ext = fmt === "jpeg" ? "jpg" : fmt;
  const quality = Number(imgQuality.value);
  const maxW = Number(imgMaxWidth.value) || 0;
  const wm = imgWatermark.value.trim();

  btnConvertImgs.disabled = true;
  for (const item of imgState.items) {
    item.status = "转换中...";
    renderImageList();
    try {
      item.outputBlob = await convertSingleImage(item.file, fmt, quality, maxW, wm);
      item.outputName = replaceExtension(item.file.name, ext);
      item.status = "已完成";
    } catch (err) {
      item.status = `失败：${err.message}`;
    }
    renderImageList();
  }
  btnConvertImgs.disabled = false;
});

btnZipAll.addEventListener("click", async () => {
  const ready = imgState.items.filter((x) => x.outputBlob);
  if (ready.length === 0) return;

  const nameCounts = new Map();
  const entries = [];
  for (const item of ready) {
    let name = item.outputName;
    const c = nameCounts.get(name) || 0;
    nameCounts.set(name, c + 1);
    if (c > 0) {
      const dot = name.lastIndexOf(".");
      name = dot > 0 ? `${name.slice(0, dot)}_${c}${name.slice(dot)}` : `${name}_${c}`;
    }
    entries.push({
      name,
      data: new Uint8Array(await item.outputBlob.arrayBuffer()),
    });
  }

  const zipBytes = buildZipArchive(entries);
  downloadBlob(new Blob([zipBytes], { type: "application/zip" }), `local-convert_${entries.length}files.zip`);
});

btnStitchLong.addEventListener("click", async () => {
  if (imgState.items.length < 2) return;
  btnStitchLong.disabled = true;
  try {
    const bitmaps = await Promise.all(imgState.items.map((x) => createImageBitmap(x.file)));
    const targetW = Number(imgMaxWidth.value) || Math.max(...bitmaps.map((b) => b.width));
    const scaled = bitmaps.map((b) => ({
      b,
      w: targetW,
      h: Math.round((b.height * targetW) / b.width),
    }));
    const totalH = scaled.reduce((sum, s) => sum + s.h, 0);

    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = totalH;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, targetW, totalH);

    let y = 0;
    for (const s of scaled) {
      ctx.drawImage(s.b, 0, y, s.w, s.h);
      s.b.close();
      y += s.h;
    }
    drawWatermark(ctx, targetW, totalH, imgWatermark.value.trim());

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    downloadBlob(blob, `stitched_long_${scaled.length}imgs.png`);
  } finally {
    btnStitchLong.disabled = imgState.items.length < 2;
  }
});

btnClearImgs.addEventListener("click", () => {
  imgState.items.forEach((x) => URL.revokeObjectURL(x.previewUrl));
  imgState.items = [];
  renderImageList();
});

imgDrop.addEventListener("click", () => imgInput.click());
imgInput.addEventListener("change", (e) => {
  addImageFiles(e.target.files);
  imgInput.value = "";
});
imgDrop.addEventListener("dragover", (e) => {
  e.preventDefault();
  imgDrop.classList.add("dragover");
});
imgDrop.addEventListener("dragleave", () => imgDrop.classList.remove("dragover"));
imgDrop.addEventListener("drop", (e) => {
  e.preventDefault();
  imgDrop.classList.remove("dragover");
  addImageFiles(e.dataTransfer.files);
});
window.addEventListener("paste", (e) => {
  const files = e.clipboardData?.files;
  if (files && files.length > 0) addImageFiles(files);
});

// ==================== 2. PDF 本地工具箱 ====================

let pdfImageFiles = [];
let pdfDocFiles = [];

const pdfImgDrop = document.getElementById("pdfImgDropzone");
const pdfImgInput = document.getElementById("pdfImgInput");
const pdfImgCount = document.getElementById("pdfImgCount");
const btnImgToPdf = document.getElementById("btnImgToPdf");

const pdfFileDrop = document.getElementById("pdfFileDropzone");
const pdfFileInput = document.getElementById("pdfFileInput");
const pdfFileCount = document.getElementById("pdfFileCount");
const pdfPageRange = document.getElementById("pdfPageRange");
const btnPdfMerge = document.getElementById("btnPdfMerge");
const btnPdfSplit = document.getElementById("btnPdfSplit");
const btnPdfToLongImg = document.getElementById("btnPdfToLongImg");
const pdfStatus = document.getElementById("pdfStatus");

function setPdfImages(files) {
  pdfImageFiles = Array.from(files).filter((f) => f.type.startsWith("image/"));
  pdfImgCount.textContent = pdfImageFiles.length
    ? `已选 ${pdfImageFiles.length} 张图片：${pdfImageFiles.map((f) => f.name).slice(0, 3).join(", ")}${pdfImageFiles.length > 3 ? "..." : ""}`
    : "未选择图片";
  btnImgToPdf.disabled = pdfImageFiles.length === 0;
}

function setPdfDocs(files) {
  pdfDocFiles = Array.from(files).filter((f) => f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf"));
  pdfFileCount.textContent = pdfDocFiles.length
    ? `已选 ${pdfDocFiles.length} 份 PDF：${pdfDocFiles.map((f) => f.name).join(" + ")}`
    : "未选择 PDF";
  btnPdfMerge.disabled = pdfDocFiles.length < 2;
  btnPdfSplit.disabled = pdfDocFiles.length === 0;
  btnPdfToLongImg.disabled = pdfDocFiles.length === 0;
}

pdfImgDrop.addEventListener("click", () => pdfImgInput.click());
pdfImgInput.addEventListener("change", (e) => setPdfImages(e.target.files));
pdfImgDrop.addEventListener("dragover", (e) => {
  e.preventDefault();
  pdfImgDrop.classList.add("dragover");
});
pdfImgDrop.addEventListener("dragleave", () => pdfImgDrop.classList.remove("dragover"));
pdfImgDrop.addEventListener("drop", (e) => {
  e.preventDefault();
  pdfImgDrop.classList.remove("dragover");
  setPdfImages(e.dataTransfer.files);
});

pdfFileDrop.addEventListener("click", () => pdfFileInput.click());
pdfFileInput.addEventListener("change", (e) => setPdfDocs(e.target.files));
pdfFileDrop.addEventListener("dragover", (e) => {
  e.preventDefault();
  pdfFileDrop.classList.add("dragover");
});
pdfFileDrop.addEventListener("dragleave", () => pdfFileDrop.classList.remove("dragover"));
pdfFileDrop.addEventListener("drop", (e) => {
  e.preventDefault();
  pdfFileDrop.classList.remove("dragover");
  setPdfDocs(e.dataTransfer.files);
});

btnImgToPdf.addEventListener("click", async () => {
  if (pdfImageFiles.length === 0) return;
  btnImgToPdf.disabled = true;
  pdfStatus.textContent = "正在本地将图片合成为 PDF...";
  try {
    const blob = await imagesToPdf(pdfImageFiles);
    downloadBlob(blob, `images_${pdfImageFiles.length}pages.pdf`);
    pdfStatus.textContent = `生成完成：共 ${pdfImageFiles.length} 页 (${formatBytes(blob.size)})。`;
  } catch (err) {
    pdfStatus.textContent = `生成失败：${err.message}`;
  } finally {
    btnImgToPdf.disabled = false;
  }
});

btnPdfMerge.addEventListener("click", async () => {
  if (pdfDocFiles.length < 2) return;
  btnPdfMerge.disabled = true;
  pdfStatus.textContent = "正在本地合并 PDF...";
  try {
    const blob = await mergePdfs(pdfDocFiles);
    downloadBlob(blob, `merged_${pdfDocFiles.length}files.pdf`);
    pdfStatus.textContent = `合并完成：${pdfDocFiles.length} 份 PDF (${formatBytes(blob.size)})。`;
  } catch (err) {
    pdfStatus.textContent = `合并失败：${err.message}`;
  } finally {
    btnPdfMerge.disabled = false;
  }
});

btnPdfSplit.addEventListener("click", async () => {
  if (pdfDocFiles.length === 0) return;
  btnPdfSplit.disabled = true;
  pdfStatus.textContent = "正在按页码本地拆分 PDF...";
  try {
    const { blob, count } = await splitPdf(pdfDocFiles[0], pdfPageRange.value);
    const outName = replaceExtension(pdfDocFiles[0].name, `extracted_${count}p.pdf`);
    downloadBlob(blob, outName);
    pdfStatus.textContent = `拆分完成：已提取 ${count} 页 (${formatBytes(blob.size)})。`;
  } catch (err) {
    pdfStatus.textContent = `拆分失败：${err.message}`;
  } finally {
    btnPdfSplit.disabled = false;
  }
});

btnPdfToLongImg.addEventListener("click", async () => {
  if (pdfDocFiles.length === 0) return;
  btnPdfToLongImg.disabled = true;
  try {
    const { blob, width, height, count } = await pdfToLongPng(
      pdfDocFiles[0],
      pdfPageRange.value,
      (msg) => (pdfStatus.textContent = msg)
    );
    const outName = replaceExtension(pdfDocFiles[0].name, "long.png");
    downloadBlob(blob, outName);
    pdfStatus.textContent = `导出长图完成：${count} 页，分辨率 ${width}×${height} (${formatBytes(blob.size)})。`;
  } catch (err) {
    pdfStatus.textContent = `导出失败：${err.message}`;
  } finally {
    btnPdfToLongImg.disabled = false;
  }
});

// ==================== 3. 音视频 & FFmpeg.wasm ====================

let currentMediaFile = null;
let currentMediaUrl = null;
const mediaDrop = document.getElementById("mediaDropzone");
const mediaInput = document.getElementById("mediaInput");
const videoPreview = document.getElementById("videoPreview");
const mediaStatus = document.getElementById("mediaStatus");
const btnVideoToGif = document.getElementById("btnVideoToGif");
const btnExtractWav = document.getElementById("btnExtractWav");
const btnCaptureFrame = document.getElementById("btnCaptureFrame");
const btnToWebm = document.getElementById("btnToWebm");
const btnFfMp4 = document.getElementById("btnFfMp4");
const btnFfMp3 = document.getElementById("btnFfMp3");
const btnFfMute = document.getElementById("btnFfMute");
const btnFfTrim = document.getElementById("btnFfTrim");
const gifStartSec = document.getElementById("gifStartSec");
const gifDurationSec = document.getElementById("gifDurationSec");
const gifFps = document.getElementById("gifFps");
const gifWidth = document.getElementById("gifWidth");

function setMediaButtonsEnabled(isVideo, enabled) {
  btnVideoToGif.disabled = !enabled || !isVideo;
  btnExtractWav.disabled = !enabled;
  btnCaptureFrame.disabled = !enabled || !isVideo;
  btnToWebm.disabled = !enabled || !isVideo;
  btnFfMp4.disabled = !enabled || !isVideo;
  btnFfMp3.disabled = !enabled;
  btnFfMute.disabled = !enabled || !isVideo;
  btnFfTrim.disabled = !enabled || !isVideo;
}

function loadMediaFile(file) {
  if (!file) return;
  if (currentMediaUrl) URL.revokeObjectURL(currentMediaUrl);
  currentMediaFile = file;
  currentMediaUrl = URL.createObjectURL(file);

  const isVideo = file.type.startsWith("video/") || /\.(mp4|webm|mov|mkv|m4v)$/i.test(file.name);
  videoPreview.src = currentMediaUrl;
  videoPreview.style.display = "block";
  setMediaButtonsEnabled(isVideo, true);
  mediaStatus.textContent = `已加载：${file.name} (${formatBytes(file.size)})`;
}

function seekVideoTo(video, timeSec) {
  return new Promise((resolve, reject) => {
    const onSeeked = () => {
      cleanup();
      resolve();
    };
    const onError = () => {
      cleanup();
      reject(new Error("视频定位帧失败"));
    };
    const cleanup = () => {
      video.removeEventListener("seeked", onSeeked);
      video.removeEventListener("error", onError);
    };
    video.addEventListener("seeked", onSeeked, { once: true });
    video.addEventListener("error", onError, { once: true });
    video.currentTime = timeSec;
  });
}

mediaDrop.addEventListener("click", () => mediaInput.click());
mediaInput.addEventListener("change", (e) => loadMediaFile(e.target.files[0]));
mediaDrop.addEventListener("dragover", (e) => {
  e.preventDefault();
  mediaDrop.classList.add("dragover");
});
mediaDrop.addEventListener("dragleave", () => mediaDrop.classList.remove("dragover"));
mediaDrop.addEventListener("drop", (e) => {
  e.preventDefault();
  mediaDrop.classList.remove("dragover");
  loadMediaFile(e.dataTransfer.files[0]);
});

btnVideoToGif.addEventListener("click", async () => {
  if (!currentMediaFile || !videoPreview.videoWidth || !videoPreview.duration) {
    mediaStatus.textContent = "请先等视频加载完成再转换。";
    return;
  }

  const start = Math.max(0, Number(gifStartSec.value) || 0);
  const maxDur = Math.max(0.2, videoPreview.duration - start);
  const duration = Math.min(maxDur, Math.max(0.5, Number(gifDurationSec.value) || 5));
  const fps = Math.max(1, Math.min(20, Number(gifFps.value) || 10));
  const targetW = Math.min(videoPreview.videoWidth, Number(gifWidth.value) || 480);
  const targetH = Math.max(1, Math.round((videoPreview.videoHeight * targetW) / videoPreview.videoWidth));
  const totalFrames = Math.max(1, Math.floor(duration * fps));
  const delayMs = Math.round(1000 / fps);

  btnVideoToGif.disabled = true;
  videoPreview.pause();

  try {
    const canvas = document.createElement("canvas");
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const frames = [];

    for (let i = 0; i < totalFrames; i++) {
      const t = Math.min(videoPreview.duration - 0.02, start + i / fps);
      mediaStatus.textContent = `正在抽取第 ${i + 1} / ${totalFrames} 帧（${targetW}x${targetH} @ ${fps}fps）...`;
      await seekVideoTo(videoPreview, t);
      ctx.drawImage(videoPreview, 0, 0, targetW, targetH);
      frames.push(new Uint8ClampedArray(ctx.getImageData(0, 0, targetW, targetH).data));
    }

    mediaStatus.textContent = `抽帧完成，正在本地编码 ${frames.length} 帧动态 GIF...`;
    await new Promise((r) => setTimeout(r, 20));

    const gifBytes = encodeAnimatedGif(frames, targetW, targetH, delayMs);
    const blob = new Blob([gifBytes], { type: "image/gif" });
    const outName = replaceExtension(currentMediaFile.name, "gif");
    downloadBlob(blob, outName);
    mediaStatus.textContent = `动态 GIF 导出成功：${outName} (${formatBytes(blob.size)}，${frames.length} 帧)`;
  } catch (err) {
    mediaStatus.textContent = `转换失败：${err.message}`;
  } finally {
    btnVideoToGif.disabled = false;
  }
});

btnExtractWav.addEventListener("click", async () => {
  if (!currentMediaFile) return;
  mediaStatus.textContent = "正在浏览器本地解码音轨并封装 WAV...";
  try {
    const arrayBuf = await currentMediaFile.arrayBuffer();
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const ctx = new AudioCtx();
    const audioBuf = await ctx.decodeAudioData(arrayBuf);
    const channels = [];
    for (let i = 0; i < audioBuf.numberOfChannels; i++) {
      channels.push(audioBuf.getChannelData(i));
    }
    const wavBytes = encodeWavFromPcm(channels, audioBuf.sampleRate);
    await ctx.close();

    const outName = replaceExtension(currentMediaFile.name, "wav");
    const blob = new Blob([wavBytes], { type: "audio/wav" });
    downloadBlob(blob, outName);
    mediaStatus.textContent = `提取成功：${outName} (${formatBytes(blob.size)})`;
  } catch (err) {
    mediaStatus.textContent = `提取失败：${err.message}`;
  }
});

btnCaptureFrame.addEventListener("click", async () => {
  if (!currentMediaFile || !videoPreview.videoWidth) {
    mediaStatus.textContent = "请先等视频加载出画面后再截图。";
    return;
  }
  const canvas = document.createElement("canvas");
  canvas.width = videoPreview.videoWidth;
  canvas.height = videoPreview.videoHeight;
  canvas.getContext("2d").drawImage(videoPreview, 0, 0);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
  const outName = `${currentMediaFile.name.replace(/\.[^.]+$/, "")}_frame_${Math.round(videoPreview.currentTime * 1000)}ms.png`;
  downloadBlob(blob, outName);
  mediaStatus.textContent = `已导出当前帧：${outName} (${canvas.width}x${canvas.height})`;
});

btnToWebm.addEventListener("click", async () => {
  if (!currentMediaFile || typeof videoPreview.captureStream !== "function") {
    mediaStatus.textContent = "当前浏览器不支持视频流录制转 WebM。";
    return;
  }
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
    ? "video/webm;codecs=vp9,opus"
    : "video/webm";

  mediaStatus.textContent = "正在实时转码为 WebM（请保持页面打开直至播完）...";
  btnToWebm.disabled = true;

  try {
    videoPreview.currentTime = 0;
    videoPreview.muted = true;
    const stream = videoPreview.captureStream();
    const chunks = [];
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    const done = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.start();
    await videoPreview.play();
    videoPreview.onended = () => {
      if (recorder.state !== "inactive") recorder.stop();
    };
    await done;

    const blob = new Blob(chunks, { type: "video/webm" });
    const outName = replaceExtension(currentMediaFile.name, "webm");
    downloadBlob(blob, outName);
    mediaStatus.textContent = `转码完成：${outName} (${formatBytes(blob.size)})`;
  } catch (err) {
    mediaStatus.textContent = `转码失败：${err.message}`;
  } finally {
    btnToWebm.disabled = false;
  }
});

async function handleFfmpegAction(argsBuilder, outExt, outMime, suffix) {
  if (!currentMediaFile) return;
  const isVideo = currentMediaFile.type.startsWith("video/") || /\.(mp4|webm|mov|mkv|m4v)$/i.test(currentMediaFile.name);
  setMediaButtonsEnabled(isVideo, false);
  try {
    const blob = await runFfmpegTask(
      currentMediaFile,
      argsBuilder,
      outExt,
      outMime,
      (msg) => (mediaStatus.textContent = msg)
    );
    const outName = replaceExtension(currentMediaFile.name, suffix ? `${suffix}.${outExt}` : outExt);
    downloadBlob(blob, outName);
    mediaStatus.textContent = `FFmpeg 完成：${outName} (${formatBytes(currentMediaFile.size)} → ${formatBytes(blob.size)})`;
  } catch (err) {
    mediaStatus.textContent = `FFmpeg 转码失败：${err.message}`;
  } finally {
    setMediaButtonsEnabled(isVideo, true);
  }
}

btnFfMp4.addEventListener("click", () =>
  handleFfmpegAction(
    (i, o) => ["-i", i, "-c:v", "libx264", "-crf", "28", "-preset", "veryfast", "-c:a", "aac", "-b:a", "128k", o],
    "mp4",
    "video/mp4",
    "compressed"
  )
);

btnFfMp3.addEventListener("click", () =>
  handleFfmpegAction(
    (i, o) => ["-i", i, "-vn", "-acodec", "libmp3lame", "-b:a", "192k", o],
    "mp3",
    "audio/mpeg",
    ""
  )
);

btnFfMute.addEventListener("click", () =>
  handleFfmpegAction(
    (i, o) => ["-i", i, "-c:v", "copy", "-an", o],
    "mp4",
    "video/mp4",
    "muted"
  )
);

btnFfTrim.addEventListener("click", () => {
  const start = Math.max(0, Number(gifStartSec.value) || 0);
  const dur = Math.max(0.5, Number(gifDurationSec.value) || 5);
  handleFfmpegAction(
    (i, o) => ["-ss", String(start), "-i", i, "-t", String(dur), "-c", "copy", o],
    "mp4",
    "video/mp4",
    `trim_${start}s`
  );
});

// ==================== 4. 开发者数据格式转换 ====================

const devInput = document.getElementById("devInput");
const devOutput = document.getElementById("devOutput");
const devStatus = document.getElementById("devStatus");

document.getElementById("btnJsonToCsv").addEventListener("click", () => {
  try {
    devOutput.value = jsonToCsv(devInput.value);
    devStatus.textContent = "JSON → CSV 转换成功。";
  } catch (err) {
    devStatus.textContent = `转换失败：${err.message}`;
  }
});

document.getElementById("btnCsvToJson").addEventListener("click", () => {
  try {
    devOutput.value = csvToJson(devInput.value);
    devStatus.textContent = "CSV → JSON 转换成功。";
  } catch (err) {
    devStatus.textContent = `转换失败：${err.message}`;
  }
});

document.getElementById("btnToBase64").addEventListener("click", () => {
  try {
    const bytes = new TextEncoder().encode(devInput.value);
    let bin = "";
    bytes.forEach((b) => (bin += String.fromCharCode(b)));
    devOutput.value = btoa(bin);
    devStatus.textContent = "UTF-8 → Base64 编码成功。";
  } catch (err) {
    devStatus.textContent = `编码失败：${err.message}`;
  }
});

document.getElementById("btnFromBase64").addEventListener("click", () => {
  try {
    const bin = atob(devInput.value.trim());
    const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
    devOutput.value = new TextDecoder().decode(bytes);
    devStatus.textContent = "Base64 → UTF-8 解码成功。";
  } catch (err) {
    devStatus.textContent = `解码失败：${err.message}`;
  }
});

document.getElementById("btnCopyDevOut").addEventListener("click", async () => {
  if (!devOutput.value) return;
  await navigator.clipboard.writeText(devOutput.value);
  devStatus.textContent = "已复制输出结果到剪贴板。";
});
