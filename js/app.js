/**
 * LocalConvert 主交互逻辑：
 * - 图片批量转换（PNG/JPG/WebP/BMP/ICO），支持剪贴板粘贴、缩放与画质调节
 * - 音视频本地处理（视频/音频提取无损 WAV、视频抽帧导出图片、视频转 WebM）
 * - 开发者格式转换（JSON <-> CSV、Base64 编解码、SVG 转高清 PNG）
 */

import {
  buildIcoFromPng,
  csvToJson,
  encodeAnimatedGif,
  encodeGifFromRgba,
  encodeWavFromPcm,
  formatBytes,
  jsonToCsv,
  replaceExtension,
} from "./codecs.js";

// ==================== 主题与 Tab 切换 ====================

const themeBtn = document.getElementById("btnTheme");
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  localStorage.setItem("lc_theme", theme);
  themeBtn.textContent = theme === "light" ? "深色模式" : "浅色模式";
}
applyTheme(localStorage.getItem("lc_theme") || "dark");
themeBtn.addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme");
  applyTheme(cur === "light" ? "dark" : "light");
});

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

// ==================== 1. 图片批量转换 ====================

const imgState = { items: [] };
const imgDrop = document.getElementById("imgDropzone");
const imgInput = document.getElementById("imgInput");
const imgList = document.getElementById("imgList");
const imgFormat = document.getElementById("imgFormat");
const imgQuality = document.getElementById("imgQuality");
const imgQualityVal = document.getElementById("imgQualityVal");
const imgMaxWidth = document.getElementById("imgMaxWidth");
const btnConvertImgs = document.getElementById("btnConvertImgs");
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
  btnConvertImgs.disabled = imgState.items.length === 0;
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

async function convertSingleImage(file, targetFmt, quality, maxWidth) {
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

  btnConvertImgs.disabled = true;
  for (const item of imgState.items) {
    item.status = "转换中...";
    renderImageList();
    try {
      item.outputBlob = await convertSingleImage(item.file, fmt, quality, maxW);
      item.outputName = replaceExtension(item.file.name, ext);
      item.status = "已完成";
    } catch (err) {
      item.status = `失败：${err.message}`;
    }
    renderImageList();
  }
  btnConvertImgs.disabled = false;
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

// ==================== 2. 音视频本地处理 ====================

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
const gifStartSec = document.getElementById("gifStartSec");
const gifDurationSec = document.getElementById("gifDurationSec");
const gifFps = document.getElementById("gifFps");
const gifWidth = document.getElementById("gifWidth");

function loadMediaFile(file) {
  if (!file) return;
  if (currentMediaUrl) URL.revokeObjectURL(currentMediaUrl);
  currentMediaFile = file;
  currentMediaUrl = URL.createObjectURL(file);

  const isVideo = file.type.startsWith("video/");
  videoPreview.src = currentMediaUrl;
  videoPreview.style.display = "block";
  btnVideoToGif.disabled = !isVideo;
  btnExtractWav.disabled = false;
  btnCaptureFrame.disabled = !isVideo;
  btnToWebm.disabled = !isVideo;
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
    mediaStatus.textContent = `动态 GIF 导出成功：${outName} (${formatBytes(blob.size)}，${frames.length} 帧，${targetW}x${targetH})`;
  } catch (err) {
    mediaStatus.textContent = `转换失败：${err.message}`;
  } finally {
    btnVideoToGif.disabled = false;
  }
});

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
    mediaStatus.textContent = `提取成功：${outName} (${formatBytes(blob.size)}，${audioBuf.sampleRate}Hz，${audioBuf.numberOfChannels} 声道)`;
  } catch (err) {
    mediaStatus.textContent = `提取失败：${err.message}（请确认文件包含受浏览器支持的音轨）`;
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

  mediaStatus.textContent = "正在实时转码为 WebM（请保持页面打开直至视频播完）...";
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

    const done = new Promise((resolve) => {
      recorder.onstop = resolve;
    });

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

// ==================== 3. 开发者数据格式转换 ====================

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
