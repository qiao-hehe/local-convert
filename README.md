<div align="center">
  <img src="assets/banner.svg" alt="LocalConvert Banner" width="100%" />

  <p>
    <a href="https://qiao-hehe.github.io/local-convert/">
      <img src="https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-3DDC84?style=flat-square&logo=githubpages&logoColor=white" alt="Live Demo" />
    </a>
    <a href="https://github.com/qiao-hehe/local-convert/actions/workflows/ci.yml">
      <img src="https://github.com/qiao-hehe/local-convert/actions/workflows/ci.yml/badge.svg" alt="CI" />
    </a>
    <img src="https://img.shields.io/badge/PWA-Offline%20Ready-8B5CF6?style=flat-square" alt="PWA Ready" />
    <img src="https://img.shields.io/badge/Privacy-100%25%20Local-38BDF8?style=flat-square" alt="100% Local" />
    <img src="https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square" alt="MIT License" />
  </p>

  <p><strong>全能隐私本地文件格式转换工作台（图片 · PDF · 音视频/FFmpeg · 开发者数据）：100% 在浏览器本地完成，文件绝不上传服务器，支持中英双语与 PWA 离线安装。</strong></p>

  <h3>👉 <a href="https://qiao-hehe.github.io/local-convert/">立即在线使用（GitHub Pages）</a></h3>
</div>

## 功能一览

### 1. 图片工具箱（零依赖原生引擎）
- **批量格式互转与压缩**：支持 `PNG` / `JPG` / `WebP` / `GIF`（内置纯 JS GIF89a + Floyd-Steinberg 抖动 + 透明保留编码器）/ `ICO`（标准 Windows 图标封装）；
- **一键打包下载 ZIP**：内置零依赖标准 CRC-32 + ZIP 打包器，批量转换后一键打包导出；
- **文字水印 & 多图纵向拼长图**：支持自定义右下角文字水印、等宽自动对齐拼长图、自动清除 EXIF 隐私信息、支持 `Ctrl+V` 直接粘贴剪贴板截图。

### 2. PDF 本地工具箱（免付费、不上传文档）
- **图片批量转 PDF**：拖入多张图片按顺序合成一份 PDF；
- **PDF 合并**：多份 PDF 一键合并；
- **PDF 按页码拆分提取**：支持 `1-3, 5, 8-10` 表达式精准抽出页面；
- **PDF 导出高清长图**：本地渲染并垂直拼接为单张高清 PNG 长图。

### 3. 音视频本地处理 & FFmpeg.wasm 专业转码
- **极速原生引擎**：**视频一键转动态 GIF**（自定义起止时间/帧率/宽度，无限循环）、视频/音频提取无损 **WAV**、视频任意帧高清 PNG 截图、实时转 WebM；
- **单线程 FFmpeg.wasm（按需加载）**：兼容 GitHub Pages 无 COOP/COEP 环境，支持 **H.264 MP4 压缩**、**任意音视频转 MP3**、**视频一键去声**、**按区间无损快速裁剪**。

### 4. 开发者数据 & 全局体验
- **JSON ⇄ CSV** 互转（完整引号/逗号转义）与 **UTF-8 ⇄ Base64** 编解码；
- **中 / EN 一键切换** + **深色 / 浅色双主题** + **PWA 离线安装到桌面**。

## 本地运行与测试

```bash
# 运行核心编解码、ZIP 与页码解析单元测试（Node.js 18+）
node --test tests/codecs.test.mjs

# 本地静态预览
python -m http.server 8080
```

## License

[MIT](LICENSE)
