#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Chengyu Atlas local upscaler: 3:4 verified artwork -> 2K WebP + 3K/4K print JPG.

Only Python 3 standard library + Pillow are required. If realesrgan-ncnn-vulkan
is available on PATH it is used for the heavy lift; otherwise (or on failure)
the script falls back to Pillow Lanczos + Unsharp Mask and records the backend.
"""

import argparse
import json
import shutil
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

try:
    from PIL import Image, ImageFilter
except ImportError:
    sys.exit("[FATAL] Pillow is required: pip install Pillow")

LANCZOS = getattr(Image, "Resampling", Image).LANCZOS
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"}
WEB_SIZE = (1792, 2400)
WEB_QUALITY_START = 88
WEB_QUALITY_FLOOR = 20
WEB_MAX_BYTES = 1500 * 1024
JPG_QUALITY = 95
PRINT_SIZES = {"3k": (2688, 3600), "4k": (3584, 4800)}
RATIO_TOLERANCE = 0.015  # +/- 1.5% against 3:4


def find_realesrgan():
    exe = shutil.which("realesrgan-ncnn-vulkan")
    if exe:
        print("[backend] realesrgan-ncnn-vulkan detected: %s" % exe)
    else:
        print("[backend] realesrgan-ncnn-vulkan not found -> Pillow Lanczos + USM")
    return exe


def collect_inputs(raw):
    path = Path(raw).expanduser()
    if path.is_file():
        return [path]
    if path.is_dir():
        items = sorted(p for p in path.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS)
        if not items:
            raise ValueError("No supported images found in directory: %s" % path)
        return items
    raise FileNotFoundError("Input path does not exist: %s" % path)


def ratio_check(img, src):
    w, h = img.size
    deviation = abs((w / float(h)) - 0.75) / 0.75
    if deviation > RATIO_TOLERANCE:
        raise ValueError(
            "Not a 3:4 portrait (deviation %.2f%% > 1.5%%): %s (%dx%d)" % (deviation * 100, src, w, h)
        )
    print("[check] %s: %dx%d, 3:4 deviation %.2f%% OK" % (src.name, w, h, deviation * 100))
    return deviation


def lanczos_usm(img, size):
    return img.resize(size, LANCZOS).filter(ImageFilter.UnsharpMask(radius=1.2, percent=110, threshold=3))


def upscale_to(img, size, exe, src, temp_dir):
    """Return (resized image, backend label)."""
    if exe:
        try:
            scale = max(2, min(4, int(round(size[1] / float(img.height)))))
            esr_out = Path(temp_dir) / (src.stem + "_esr.png")
            cmd = [
                exe, "-i", str(src), "-o", str(esr_out),
                "-n", "realesrgan-x4plus", "-s", str(scale), "-f", "png",
            ]
            proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=900)
            if proc.returncode != 0 or not esr_out.exists():
                detail = (proc.stderr or proc.stdout or b"").decode("utf-8", "replace").strip()[:300]
                raise RuntimeError("exit %d: %s" % (proc.returncode, detail))
            with Image.open(esr_out) as esr:
                base = esr.convert("RGB").resize(size, LANCZOS)
            print("[backend] %s used Real-ESRGAN x%d for %s" % (src.name, scale, src.name))
            return base, "realesrgan-ncnn-vulkan-x%d+lanczos" % scale
        except Exception as exc:  # fall back, never abort the batch
            print("[backend] Real-ESRGAN failed for %s (%s) -> Pillow fallback" % (src.name, exc))
    return lanczos_usm(img, size), "pillow-lanczos-usm"


def save_webp(img, dest):
    quality = WEB_QUALITY_START
    while True:
        img.save(dest, "WEBP", quality=quality, method=6)
        bytes_size = dest.stat().st_size
        if bytes_size <= WEB_MAX_BYTES or quality <= WEB_QUALITY_FLOOR:
            break
        quality -= 4
    if bytes_size > WEB_MAX_BYTES:
        print("[warn] %s is %.1f KB even at quality %d" % (dest.name, bytes_size / 1024.0, quality))
    return quality, bytes_size


def save_jpg(img, dest):
    img.save(dest, "JPEG", quality=JPG_QUALITY, subsampling=0, optimize=True)
    return dest.stat().st_size


def describe(path, size, backend, quality=None):
    result = {
        "path": str(path),
        "width": size[0],
        "height": size[1],
        "bytes": path.stat().st_size,
        "backend": backend,
    }
    if quality is not None:
        result["quality"] = quality
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, help="Source image file or directory of 3:4 portraits")
    parser.add_argument("--out", required=True, help="Output root directory")
    parser.add_argument("--mode", choices=["3k", "4k"], default="3k", help="Print spec (default: 3k)")
    args = parser.parse_args()

    exe = find_realesrgan()
    out_root = Path(args.out).expanduser()
    web_dir = out_root / "web_2k"
    print_dir = out_root / "print_3k"
    web_dir.mkdir(parents=True, exist_ok=True)
    print_dir.mkdir(parents=True, exist_ok=True)

    print_size = PRINT_SIZES[args.mode]
    report = {
        "generatedAt": datetime.now(timezone.utc).astimezone().isoformat(timespec="seconds"),
        "mode": args.mode,
        "webSize": {"width": WEB_SIZE[0], "height": WEB_SIZE[1]},
        "printSize": {"width": print_size[0], "height": print_size[1]},
        "realesrganAvailable": bool(exe),
        "items": [],
        "failed": [],
    }

    temp_root = out_root / "_esr_tmp"
    temp_root.mkdir(parents=True, exist_ok=True)
    try:
        for src in collect_inputs(args.input):
            try:
                with Image.open(src) as opened:
                    img = opened.convert("RGB")
                    original_size = img.size
                deviation = ratio_check(img, src)
                stem = src.stem

                web_img, web_backend = upscale_to(img, WEB_SIZE, exe, src, temp_root)
                web_path = web_dir / ("%s_hd_2k.webp" % stem)
                web_q, _ = save_webp(web_img, web_path)
                print("[output] %s %dx%d q=%d" % (web_path.name, WEB_SIZE[0], WEB_SIZE[1], web_q))

                print_img, print_backend = upscale_to(img, print_size, exe, src, temp_root)
                print_path = print_dir / ("%s_hd_%s.jpg" % (stem, args.mode))
                save_jpg(print_img, print_path)
                print("[output] %s %dx%d" % (print_path.name, print_size[0], print_size[1]))

                report["items"].append({
                    "input": str(src),
                    "stem": stem,
                    "originalSize": {"width": original_size[0], "height": original_size[1]},
                    "ratioDeviationPct": round(deviation * 100, 3),
                    "outputs": {
                        "web_2k": describe(web_path, WEB_SIZE, web_backend, web_q),
                        "print_3k": describe(print_path, print_size, print_backend, JPG_QUALITY),
                    },
                })
            except Exception as exc:
                report["failed"].append({"input": str(src), "error": str(exc)})
                print("[FAILED] %s: %s" % (src, exc))
    finally:
        shutil.rmtree(temp_root, ignore_errors=True)

    report_path = out_root / "report.json"
    with open(str(report_path), "w", encoding="utf-8", newline="\n") as fh:
        json.dump(report, fh, ensure_ascii=False, indent=2)
        fh.write("\n")
    print("[report] %s | ok=%d failed=%d" % (report_path, len(report["items"]), len(report["failed"])))
    return 1 if report["failed"] else 0


if __name__ == "__main__":
    sys.exit(main())
