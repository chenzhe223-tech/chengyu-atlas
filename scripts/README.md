# scripts/ 运维脚本速查（Windows PowerShell 5.1）

- `powershell -ExecutionPolicy Bypass -File .\scripts\audit.ps1` — 离线 QA：校验 23 城验收覆盖、缺图与共享拼贴复用，发现硬违规退出码 1。
- `powershell -ExecutionPolicy Bypass -File .\scripts\add-poster.ps1 -City shanghai -Id sh13 -Name "地标" -Cat "核心地标" -Lat 31.2 -Lng 121.4 -Anchor "单视角锚点" -File "D:\Downloads\poster.webp"` — 单张 2K WebP 入库（复制图片 + 更新 cities.json + 登记 verified_posters.json，UTF-8 无 BOM）。
- `powershell -ExecutionPolicy Bypass -File .\scripts\batch-import.ps1 -CsvPath .\data\batch_queue_bj_sh.csv` — 按 CSV 逐行批量入库（跳过 `file` 为空的行），结束后自动执行一次 audit.ps1。
- `powershell -ExecutionPolicy Bypass -File .\scripts\preview.ps1 -Port 8080 -NoBrowser` — 零管理员本地静态预览（优先 Python http.server，降级 .NET TcpListener）。
- `powershell -ExecutionPolicy Bypass -File .\scripts\deploy.ps1 -DryRun` — 部署预演：只跑审计 + 状态检查，不 add/commit/push。
- `powershell -ExecutionPolicy Bypass -File .\scripts\deploy.ps1 -DryRun -DeployWorker` — Worker 部署预演：审计 + 在 `$env:TEMP\chengyu_deploy_dist` 组装纯净产物 + 打印待执行指令。
- `powershell -ExecutionPolicy Bypass -File .\scripts\deploy.ps1 -DeployWorker -Message "chore: batch import"` — 审计 → 纯净产物 → commit/push → `wrangler deploy` → 首页与 `/data/verified_posters.json` HTTP 200 校验。
- `python scripts\upscale_posters.py --input assets\posters\lm_sh_wukang.webp --out $env:TEMP\chengyu_upscale_test --mode 3k` — 3:4 竖图超分：输出 1792×2400 WebP（≤1500KB）与 2688×3600 `<stem>_hd_3k.jpg` + report.json；`--mode 4k` 输出 3584×4800 `<stem>_hd_4k.jpg`。

> 所有 PS 脚本禁用 `&&`/`??`/`-AsHashtable`；写 JSON 统一 `[Text.UTF8Encoding]::new($false)`（无 BOM）。
> `upscale_posters.py` 优先调用 `realesrgan-ncnn-vulkan`，未安装或调用失败时降级 Pillow Lanczos + USM，并在日志与 report.json 中注明后端。
