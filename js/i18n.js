/**
 * LocalConvert 中英文双语国际化模块（i18n）。
 */

export const DICT = {
  zh: {
    brandSub: "纯浏览器本地极速工作台 · 文件绝不上传服务器",
    pillLocal: "● 100% 本地离线处理",
    btnInstallPwa: "安装到桌面",
    tabImage: "图片工具箱",
    tabPdf: "PDF 工具箱",
    tabMedia: "音视频 & FFmpeg",
    tabDev: "JSON / CSV / Base64",
    imgTitle: "图片批量转换 · 压缩 · 水印 · 拼长图",
    imgSub: "支持 PNG / JPG / WebP / GIF / ICO 互转，支持多图拖拽、Ctrl+V 粘贴、文字水印、多图拼长图与一键打包 ZIP。",
    imgDropStrong: "点击选择图片，或直接拖拽多张图片到这里",
    imgDropSpan: "支持 PNG、JPG、WebP、GIF、BMP、SVG（自动清除 EXIF 隐私）",
    lblTargetFmt: "目标格式",
    lblQuality: "压缩画质：",
    lblMaxWidth: "最大宽度（px，0 为原尺寸）",
    lblWatermark: "文字水印（留空不加）",
    btnConvertImgs: "开始批量转换",
    btnZipAll: "一键打包下载 ZIP",
    btnStitchLong: "多图纵向拼长图",
    btnClearImgs: "清空列表",
    pdfTitle: "PDF 本地工具箱（零上传，免付费）",
    pdfSub: "支持多图转 PDF、多份 PDF 合并、按页码拆分提取、以及 PDF 渲染导出高清长图。",
    pdfImgTitle: "1. 图片批量转 PDF",
    pdfImgDrop: "点击或拖入多张图片，按顺序生成一份 PDF",
    btnImgToPdf: "生成并下载 PDF",
    pdfOpsTitle: "2. PDF 合并 / 拆分 / 转长图",
    pdfOpsDrop: "点击或拖入 1 份或多份 PDF 文件",
    lblPageRange: "拆分提取页码（如 1-3, 5；留空提取全部）",
    btnPdfMerge: "合并为单个 PDF",
    btnPdfSplit: "按页码拆分导出",
    btnPdfToLongImg: "导出为高清长图 (PNG)",
    mediaTitle: "音视频本地处理 & FFmpeg.wasm 专业转码",
    mediaSub: "内置极速原生引擎（视频转动态 GIF / 提取 WAV / 抽帧），并支持按需加载单线程 FFmpeg.wasm 实现本地 MP4 压缩、转 MP3、去声与裁剪。",
    mediaDropStrong: "点击或拖拽视频 / 音频文件到这里",
    mediaDropSpan: "支持 MP4、WebM、MOV、MKV、MP3、M4A、OGG、FLAC、WAV",
    btnVideoToGif: "视频转为动态 GIF",
    btnExtractWav: "提取无损 WAV",
    btnCaptureFrame: "截取当前帧 (PNG)",
    btnToWebm: "原生转 WebM",
    ffTitle: "FFmpeg.wasm 专业本地转码（首次点击按需加载 ~30MB 引擎）",
    btnFfMp4: "压缩为 H.264 MP4",
    btnFfMp3: "提取 / 转为 MP3",
    btnFfMute: "视频一键去声",
    btnFfTrim: "按区间精准裁剪",
    devTitle: "结构化数据 & 编码互转",
    devSub: "纯本地完成 JSON ⇄ CSV 互转及 UTF-8 ⇄ Base64 编解码，敏感数据不外泄。",
    lblDevIn: "输入内容",
    lblDevOut: "转换结果",
  },
  en: {
    brandSub: "100% Local In-Browser File Workbench · Zero Server Upload",
    pillLocal: "● 100% Offline Local",
    btnInstallPwa: "Install App",
    tabImage: "Image Studio",
    tabPdf: "PDF Toolbox",
    tabMedia: "Audio & Video",
    tabDev: "JSON / CSV / Base64",
    imgTitle: "Batch Image Convert · Compress · Watermark · Stitch",
    imgSub: "Convert PNG/JPG/WebP/GIF/ICO locally. Supports drag & drop, Ctrl+V paste, watermark, vertical long-image stitching & ZIP export.",
    imgDropStrong: "Click to pick images or drag & drop multiple files here",
    imgDropSpan: "PNG, JPG, WebP, GIF, BMP, SVG (EXIF metadata automatically stripped)",
    lblTargetFmt: "Target Format",
    lblQuality: "Quality: ",
    lblMaxWidth: "Max Width (px, 0 = original)",
    lblWatermark: "Text Watermark (optional)",
    btnConvertImgs: "Convert All",
    btnZipAll: "Download All as ZIP",
    btnStitchLong: "Stitch Long Image",
    btnClearImgs: "Clear List",
    pdfTitle: "Local PDF Toolbox (100% Private & Free)",
    pdfSub: "Images to PDF, merge multiple PDFs, split/extract pages by range, and render PDF pages into a single long PNG.",
    pdfImgTitle: "1. Images to PDF",
    pdfImgDrop: "Click or drop multiple images to combine into one PDF",
    btnImgToPdf: "Create & Download PDF",
    pdfOpsTitle: "2. Merge / Split / PDF to Long Image",
    pdfOpsDrop: "Click or drop one or more PDF files here",
    lblPageRange: "Page ranges to extract (e.g. 1-3, 5; empty = all)",
    btnPdfMerge: "Merge into 1 PDF",
    btnPdfSplit: "Extract Pages",
    btnPdfToLongImg: "Export as Long PNG",
    mediaTitle: "Local Media Tools & FFmpeg.wasm Transcoding",
    mediaSub: "Instant native tools (Video to Animated GIF, WAV extract, frame capture) plus on-demand single-thread FFmpeg.wasm for MP4 compression, MP3, Mute & Trim.",
    mediaDropStrong: "Click or drop a video / audio file here",
    mediaDropSpan: "MP4, WebM, MOV, MKV, MP3, M4A, OGG, FLAC, WAV",
    btnVideoToGif: "Video to Animated GIF",
    btnExtractWav: "Extract Lossless WAV",
    btnCaptureFrame: "Capture Frame (PNG)",
    btnToWebm: "Convert to WebM",
    ffTitle: "FFmpeg.wasm Pro Transcoding (downloads ~30MB core on first use)",
    btnFfMp4: "Compress H.264 MP4",
    btnFfMp3: "Convert to MP3",
    btnFfMute: "Remove Audio (Mute)",
    btnFfTrim: "Trim Clip (Start/Dur)",
    devTitle: "Developer Data & Encoding",
    devSub: "Convert JSON ⇄ CSV and UTF-8 ⇄ Base64 completely offline.",
    lblDevIn: "Input",
    lblDevOut: "Output",
  },
};

export function applyLanguage(lang) {
  const safeLang = lang === "en" ? "en" : "zh";
  const table = DICT[safeLang];
  document.documentElement.lang = safeLang === "en" ? "en" : "zh-CN";
  localStorage.setItem("lc_lang", safeLang);

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (table[key] !== undefined) {
      el.textContent = table[key];
    }
  });
  return safeLang;
}
