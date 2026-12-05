// 城舆 · CHENGYU ATLAS — 运行时环境与资产 CDN 配置
// 本地开发与 Cloudflare Pages 默认使用相对路径 './assets/posters'
// 当你把图片上传至 Cloudflare R2 后，只需将 ASSET_BASE 替换为你的 R2 自定义域名即可：
// 例如: export const ASSET_BASE = "https://assets.chengyu-atlas.com/posters";
window.CHENGYU_CONFIG = {
  ASSET_BASE: "./assets/posters",
  API_BASE: "", // 后续接入 Cloudflare Worker 实时生图代理时填写，如 "https://api.chengyu-atlas.com"
  VERSION: "2.0.0-modular"
};

window.resolveAsset = function(filename) {
  if (!filename) return "";
  if (filename.startsWith("http://") || filename.startsWith("https://") || filename.startsWith("data:")) {
    return filename;
  }
  return `${window.CHENGYU_CONFIG.ASSET_BASE.replace(/\/$/, "")}/${filename}`;
};
