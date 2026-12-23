<div align="center">
  <img src="assets/banner.svg" alt="LocalConvert Banner" width="100%" />

  <p>
    <a href="https://qiao-hehe.github.io/local-convert/">
      <img src="https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-3DDC84?style=flat-square&logo=githubpages&logoColor=white" alt="Live Demo" />
    </a>
    <a href="https://github.com/qiao-hehe/local-convert/actions/workflows/ci.yml">
      <img src="https://github.com/qiao-hehe/local-convert/actions/workflows/ci.yml/badge.svg" alt="CI" />
    </a>
    <img src="https://img.shields.io/badge/Privacy-100%25%20Local-38BDF8?style=flat-square" alt="100% Local" />
    <img src="https://img.shields.io/badge/Dependencies-Zero-0EA5E9?style=flat-square" alt="Zero Dependencies" />
    <img src="https://img.shields.io/badge/License-MIT-F59E0B?style=flat-square" alt="MIT License" />
  </p>

  <p><strong>100% 本地隐私安全的文件格式转换站：图片、音视频与开发者数据全部在浏览器本地完成，文件永不上传服务器。</strong></p>

  <h3>👉 <a href="https://qiao-hehe.github.io/local-convert/">立即在线使用（GitHub Pages）</a></h3>
</div>

## 核心特性

- **100% 隐私安全，零上传**：所有解析、编码与转换全部在用户浏览器本地内存执行，无后端服务器、无广告、无大小/次数限制。
- **图片批量转换与压缩**：
  - 支持 `PNG` / `JPG` / `WebP` / `ICO`（标准 Windows 图标封装）互转；
  - 支持多图批量拖拽与 `Ctrl+V` 剪贴板截图粘贴；
  - 支持画质调节、最大宽度等比缩放、自动剥离 EXIF 隐私信息，并实时展示压缩前后体积变化。
- **音视频本地处理**：
  - **视频 / 音频提取无损 WAV**：基于 Web Audio API + 原生 16-bit PCM WAV 编码器；
  - **视频任意帧高清截图**：一键导出当前播放时间点的无损 PNG；
  - **视频转 WebM**：基于浏览器原生 MediaRecorder 实时转码。
- **开发者数据互转**：支持 `JSON ⇄ CSV`（完整引号/逗号转义）与 `UTF-8 ⇄ Base64` 编解码。
- **零构建依赖**：纯原生 ES Modules，直接部署到 GitHub Pages 即可秒开使用，支持深色/浅色双主题切换。

## 本地运行与测试

```bash
# 运行核心编解码单元测试（Node.js 18+）
node --test tests/codecs.test.mjs

# 本地静态预览（任选其一）
python -m http.server 8080
```

## License

[MIT](LICENSE)
