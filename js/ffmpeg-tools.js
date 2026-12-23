/**
 * 单线程 FFmpeg.wasm 按需加载封装（兼容 GitHub Pages 无 COOP/COEP 响应头环境）。
 * 首次调用时动态下载 @ffmpeg/ffmpeg 与 @ffmpeg/core（单线程），支持：
 * - 视频压缩转 H.264 MP4
 * - 任意音视频转 MP3
 * - 视频一键去声（Mute）
 * - 视频按开始时间与持续时长精准裁剪
 */

const FFMPEG_BASE = "https://cdn.jsdelivr.net/npm/@ffmpeg/ffmpeg@0.12.10/dist/esm";
const CORE_BASE = "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.6/dist/esm";

let ffmpegInstance = null;

async function fetchAsBlobUrl(url, mimeType) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`拉取引擎资源失败 (${res.status}): ${url}`);
  const buf = await res.arrayBuffer();
  return URL.createObjectURL(new Blob([buf], { type: mimeType }));
}

async function ensureFfmpeg(onStatus) {
  if (ffmpegInstance) return ffmpegInstance;

  onStatus("首次使用：正在加载单线程 FFmpeg.wasm 引擎（约 30 MB，仅加载一次）...");
  const { FFmpeg } = await import(`${FFMPEG_BASE}/index.js`);
  const ff = new FFmpeg();
  ff.on("progress", ({ progress }) => {
    if (Number.isFinite(progress)) {
      onStatus(`FFmpeg 本地转码中：${Math.min(100, Math.round(progress * 100))}%`);
    }
  });

  // 使用 Blob URL 避免 GitHub Pages 跨域 Worker 限制
  const coreURL = await fetchAsBlobUrl(`${CORE_BASE}/ffmpeg-core.js`, "text/javascript");
  const wasmURL = await fetchAsBlobUrl(`${CORE_BASE}/ffmpeg-core.wasm`, "application/wasm");
  const classWorkerURL = await fetchAsBlobUrl(`${FFMPEG_BASE}/worker.js`, "text/javascript");

  await ff.load({ coreURL, wasmURL, classWorkerURL });
  ffmpegInstance = ff;
  return ff;
}

/**
 * 执行一次 FFmpeg 转码任务并返回输出 Blob。
 * @param {File} file - 输入媒体文件
 * @param {string[]} argsBuilder - 回调 (inName, outName) => ffmpeg 参数数组
 * @param {string} outExt - 输出扩展名
 * @param {string} outMime - 输出 MIME 类型
 * @param {(msg: string) => void} onStatus - 状态回调
 * @returns {Promise<Blob>}
 */
export async function runFfmpegTask(file, argsBuilder, outExt, outMime, onStatus) {
  const ff = await ensureFfmpeg(onStatus);
  const extMatch = file.name.match(/\.([a-zA-Z0-9]+)$/);
  const inExt = extMatch ? extMatch[1].toLowerCase() : "dat";
  const inName = `input.${inExt}`;
  const outName = `output.${outExt}`;

  onStatus("正在写入浏览器本地虚拟文件系统...");
  const bytes = new Uint8Array(await file.arrayBuffer());
  await ff.writeFile(inName, bytes);

  try {
    const args = argsBuilder(inName, outName);
    onStatus("FFmpeg 正在本地转码，请勿关闭页面...");
    const exitCode = await ff.exec(args);
    if (exitCode !== 0) {
      throw new Error(`FFmpeg 转码返回错误码 ${exitCode}`);
    }
    const outData = await ff.readFile(outName);
    return new Blob([outData.buffer], { type: outMime });
  } finally {
    await ff.deleteFile(inName).catch(() => {});
    await ff.deleteFile(outName).catch(() => {});
  }
}
