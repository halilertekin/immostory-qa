"""
RealEstateVideoGenerator

Production-grade slideshow generator for real estate:
- 1920x1080 output
- Blurred background fill (no black bars)
- Ken Burns zoom/pan per image
- XFade transitions
- Intro slide (blue background) generated via Pillow
- Lower-third overlay (semi-transparent bar + metadata) generated via Pillow
- Optional background music (loop + fade-out)

FFmpeg is executed via subprocess with a single, explicit filter_complex graph.
"""

from __future__ import annotations

import json
import os
import shlex
import subprocess
import tempfile
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple

from PIL import Image, ImageDraw, ImageFont


class RealEstateVideoGeneratorError(RuntimeError):
    pass


@dataclass(frozen=True)
class VideoSpec:
    width: int = 1920
    height: int = 1080
    fps: int = 30
    image_seconds: float = 5.0
    transition_seconds: float = 0.5
    intro_seconds: float = 3.0
    audio_fade_out_seconds: float = 2.0


class RealEstateVideoGenerator:
    def __init__(
        self,
        *,
        ffmpeg_path: str = "ffmpeg",
        work_dir: Optional[str | Path] = None,
        font_path: Optional[str | Path] = None,
    ) -> None:
        self._ffmpeg_path = ffmpeg_path
        self._work_dir = Path(work_dir) if work_dir else None
        self._font_path = Path(font_path) if font_path else None

    def generate(
        self,
        images: Sequence[str | Path],
        metadata: Dict[str, str],
        *,
        output_path: str | Path,
        music_path: Optional[str | Path] = None,
        transition: str = "fade",
    ) -> Path:
        """
        Generate a single MP4 slideshow video.

        Args:
            images: Local image file paths.
            metadata: {"price": "...", "address": "...", "specs": "..."} (all optional).
            output_path: Output MP4 path.
            music_path: Optional MP3 path for background music.
            transition: xfade transition type (e.g. fade, wipeleft, circleopen).
        """
        spec = VideoSpec()
        output_path = Path(output_path)

        image_paths = [Path(p) for p in images]
        if not image_paths:
            raise RealEstateVideoGeneratorError("images list is empty")
        for p in image_paths:
            if not p.exists():
                raise RealEstateVideoGeneratorError(f"image not found: {p}")

        if music_path is not None:
            music_path = Path(music_path)
            if not music_path.exists():
                raise RealEstateVideoGeneratorError(f"music not found: {music_path}")

        output_path.parent.mkdir(parents=True, exist_ok=True)

        with self._tmp_dir() as tmp:
            tmp = Path(tmp)
            intro_png = tmp / "intro.png"
            lower_third_png = tmp / "lower_third.png"

            self._render_intro_png(intro_png, metadata, spec)
            self._render_lower_third_png(lower_third_png, metadata, spec)

            cmd = self._build_ffmpeg_command(
                intro_png=intro_png,
                images=image_paths,
                lower_third_png=lower_third_png,
                music_path=music_path,
                output_path=output_path,
                spec=spec,
                transition=transition,
            )

            self._run(cmd)

        return output_path

    # ---------------------------------------------------------------------
    # Pillow assets
    # ---------------------------------------------------------------------

    def _render_intro_png(self, path: Path, metadata: Dict[str, str], spec: VideoSpec) -> None:
        """
        Solid blue intro slide with title + price.
        We keep the bottom ~14% relatively empty so the lower-third can fade in later if desired.
        """
        bg = (18, 58, 120)  # deep blue
        img = Image.new("RGB", (spec.width, spec.height), bg)
        draw = ImageDraw.Draw(img)

        title = (metadata.get("address") or "").strip() or "Property"
        price = (metadata.get("price") or "").strip()

        # Fonts
        title_font = self._load_font(size=72)
        price_font = self._load_font(size=90, bold=True)

        # Layout
        center_x = spec.width // 2
        center_y = int(spec.height * 0.42)

        # Title
        self._draw_centered_text(
            draw,
            text=title,
            x=center_x,
            y=center_y - 70,
            font=title_font,
            fill=(255, 255, 255),
            stroke_fill=(0, 0, 0),
            stroke_width=2,
        )

        # Price
        if price:
            self._draw_centered_text(
                draw,
                text=price,
                x=center_x,
                y=center_y + 30,
                font=price_font,
                fill=(255, 255, 255),
                stroke_fill=(0, 0, 0),
                stroke_width=2,
            )

        img.save(path, format="PNG")

    def _render_lower_third_png(self, path: Path, metadata: Dict[str, str], spec: VideoSpec) -> None:
        """
        Transparent PNG with a semi-transparent dark bar at the bottom + metadata text.
        We overlay this with FFmpeg (enable after intro).
        """
        img = Image.new("RGBA", (spec.width, spec.height), (0, 0, 0, 0))
        draw = ImageDraw.Draw(img)

        bar_h = int(spec.height * 0.14)
        bar_y0 = spec.height - bar_h
        draw.rectangle([0, bar_y0, spec.width, spec.height], fill=(0, 0, 0, 160))

        padding_x = 64
        padding_y = 28

        price = (metadata.get("price") or "").strip()
        address = (metadata.get("address") or "").strip()
        specs = (metadata.get("specs") or "").strip()

        title_font = self._load_font(size=52, bold=True)
        small_font = self._load_font(size=34)

        # First line: price (left) + specs (right)
        if price:
            draw.text((padding_x, bar_y0 + padding_y), price, font=title_font, fill=(255, 255, 255, 255))

        if specs:
            w_specs = draw.textlength(specs, font=small_font)
            draw.text(
                (spec.width - padding_x - int(w_specs), bar_y0 + padding_y + 10),
                specs,
                font=small_font,
                fill=(220, 220, 220, 255),
            )

        # Second line: address (left)
        if address:
            draw.text(
                (padding_x, bar_y0 + padding_y + 62),
                address,
                font=small_font,
                fill=(220, 220, 220, 255),
            )

        img.save(path, format="PNG")

    def _load_font(self, *, size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
        """
        Best-effort font loading; in production pass `font_path` explicitly.
        """
        candidates: List[Path] = []
        if self._font_path:
            candidates.append(self._font_path)

        # Common fonts on Linux/macOS
        candidates.extend(
            [
                Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
                Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf") if bold else Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"),
                Path("/System/Library/Fonts/Supplemental/Arial.ttf"),
                Path("/System/Library/Fonts/Supplemental/Arial Bold.ttf") if bold else Path("/System/Library/Fonts/Supplemental/Arial.ttf"),
            ]
        )

        for p in candidates:
            try:
                if p.exists():
                    return ImageFont.truetype(str(p), size=size)
            except Exception:
                continue

        # Final fallback (bitmap) – not ideal but prevents hard failure.
        return ImageFont.load_default()

    def _draw_centered_text(
        self,
        draw: ImageDraw.ImageDraw,
        *,
        text: str,
        x: int,
        y: int,
        font: ImageFont.ImageFont,
        fill: Tuple[int, int, int],
        stroke_fill: Tuple[int, int, int] = (0, 0, 0),
        stroke_width: int = 0,
    ) -> None:
        bbox = draw.textbbox((0, 0), text, font=font, stroke_width=stroke_width)
        w = bbox[2] - bbox[0]
        h = bbox[3] - bbox[1]
        draw.text(
            (x - w // 2, y - h // 2),
            text,
            font=font,
            fill=fill,
            stroke_fill=stroke_fill,
            stroke_width=stroke_width,
        )

    # ---------------------------------------------------------------------
    # FFmpeg command
    # ---------------------------------------------------------------------

    def _build_ffmpeg_command(
        self,
        *,
        intro_png: Path,
        images: Sequence[Path],
        lower_third_png: Path,
        music_path: Optional[Path],
        output_path: Path,
        spec: VideoSpec,
        transition: str,
    ) -> List[str]:
        """
        Constructs a single FFmpeg invocation.

        Filter graph structure (high-level):

        - Intro segment (3s): [0:v] -> fps/trim -> [v0]
        - Each photo segment (5s):
            [i:v]split=2[base_i][orig_i];
            [orig_i]scale+crop+boxblur -> [bg_i]
            [base_i]scale(fit) -> [fg_i]
            [bg_i][fg_i]overlay -> [merged_i]
            [merged_i]zoompan -> [vi]
        - Chain xfade transitions between v0, v1..vn into [vseq]
        - Overlay lower-third PNG after intro only:
            [vseq][ov]overlay=enable='gte(t, introSeconds)' -> [vout]
        - Audio:
            music (loop) or anullsrc -> atrim to totalDuration -> afade-out -> [aout]
        """

        # Total duration with overlaps (xfade reduces by transition per join)
        seg_durations: List[float] = [spec.intro_seconds] + [spec.image_seconds] * len(images)
        total_duration = sum(seg_durations) - spec.transition_seconds * (len(seg_durations) - 1)
        total_duration = max(0.1, total_duration)

        # Inputs
        cmd: List[str] = [self._ffmpeg_path, "-y", "-hide_banner", "-loglevel", "error"]

        # 0: intro png
        cmd += ["-loop", "1", "-t", str(spec.intro_seconds), "-i", str(intro_png)]

        # 1..N: photo png/jpg
        for p in images:
            cmd += ["-loop", "1", "-t", str(spec.image_seconds), "-i", str(p)]

        # overlay image (looped)
        overlay_index = 1 + len(images)
        cmd += ["-loop", "1", "-i", str(lower_third_png)]

        # audio input
        audio_index: int
        if music_path:
            audio_index = overlay_index + 1
            cmd += ["-stream_loop", "-1", "-i", str(music_path)]
        else:
            audio_index = overlay_index + 1
            cmd += ["-f", "lavfi", "-i", "anullsrc=channel_layout=stereo:sample_rate=44100"]

        # Filter graph
        filters: List[str] = []

        # Intro: make sure timestamps start at 0
        filters.append(
            f"[0:v]fps={spec.fps},scale={spec.width}:{spec.height},setsar=1,format=rgba,"
            f"trim=duration={spec.intro_seconds},setpts=PTS-STARTPTS[v0]"
        )

        # Photo segments
        frames_per_image = int(round(spec.image_seconds * spec.fps))

        def ken_burns_expr(idx: int) -> Tuple[str, str, str]:
            # Provide variety without randomness (deterministic by idx).
            patterns = [
                ("min(zoom+0.0007,1.10)", "iw/2-(iw/zoom/2)+on*0.4", "ih/2-(ih/zoom/2)"),
                ("min(zoom+0.0006,1.10)", "iw/2-(iw/zoom/2)-on*0.35", "ih/2-(ih/zoom/2)"),
                ("min(zoom+0.0008,1.12)", "iw/2-(iw/zoom/2)", "ih/2-(ih/zoom/2)-on*0.35"),
                ("min(zoom+0.0008,1.12)", "iw/2-(iw/zoom/2)", "ih/2-(ih/zoom/2)+on*0.30"),
            ]
            return patterns[idx % len(patterns)]

        for i in range(len(images)):
            input_idx = 1 + i
            vlabel = f"v{i+1}"

            z, x, y = ken_burns_expr(i)

            # Blurred background fill + Ken Burns
            filters.append(
                f"[{input_idx}:v]fps={spec.fps},split=2[base{i}][orig{i}];"
                f"[orig{i}]scale={spec.width}:{spec.height}:force_original_aspect_ratio=increase,"
                f"crop={spec.width}:{spec.height},boxblur=20:10[bg{i}];"
                f"[base{i}]scale={spec.width}:{spec.height}:force_original_aspect_ratio=decrease[fg{i}];"
                f"[bg{i}][fg{i}]overlay=(W-w)/2:(H-h)/2,format=rgba,"
                f"zoompan=z='{z}':x='{x}':y='{y}':d={frames_per_image}:s={spec.width}x{spec.height}:fps={spec.fps},"
                f"trim=duration={spec.image_seconds},setpts=PTS-STARTPTS[{vlabel}]"
            )

        # XFade chain
        current = "v0"
        current_duration = seg_durations[0]
        out_label = ""
        for i in range(1, len(seg_durations)):
            nxt = f"v{i}"
            out_label = f"vx{i}"
            offset = max(0.0, current_duration - spec.transition_seconds)
            filters.append(
                f"[{current}][{nxt}]xfade=transition={transition}:duration={spec.transition_seconds}:offset={offset}[{out_label}]"
            )
            # output duration after xfade
            current_duration = current_duration + seg_durations[i] - spec.transition_seconds
            current = out_label

        seq_label = out_label or "v0"

        # Lower third overlay (enable after intro)
        filters.append(f"[{overlay_index}:v]scale={spec.width}:{spec.height},format=rgba[ov]")
        filters.append(
            f"[{seq_label}][ov]overlay=0:0:enable='gte(t,{spec.intro_seconds})',format=yuv420p[vout]"
        )

        # Audio: trim to total + fade-out at end
        fade_start = max(0.0, total_duration - spec.audio_fade_out_seconds)
        filters.append(
            f"[{audio_index}:a]atrim=0:{total_duration},asetpts=PTS-STARTPTS,"
            f"afade=t=out:st={fade_start}:d={spec.audio_fade_out_seconds}[aout]"
        )

        cmd += [
            "-filter_complex",
            ";".join(filters),
            "-map",
            "[vout]",
            "-map",
            "[aout]",
            "-c:v",
            "libx264",
            "-preset",
            "medium",
            "-crf",
            "20",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-pix_fmt",
            "yuv420p",
            "-movflags",
            "+faststart",
            "-r",
            str(spec.fps),
            "-t",
            str(total_duration),
            str(output_path),
        ]

        return cmd

    # ---------------------------------------------------------------------
    # subprocess
    # ---------------------------------------------------------------------

    def _run(self, cmd: Sequence[str]) -> None:
        try:
            completed = subprocess.run(
                list(cmd),
                check=True,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                text=True,
            )
            _ = completed.stdout  # reserved for future debug logs
        except subprocess.CalledProcessError as e:
            stderr = (e.stderr or "").strip()
            tail = "\n".join(stderr.splitlines()[-50:]) if stderr else ""
            raise RealEstateVideoGeneratorError(
                "FFmpeg failed.\n"
                f"Command: {self._format_cmd(cmd)}\n"
                f"Stderr (tail):\n{tail}"
            ) from e

    def _format_cmd(self, cmd: Sequence[str]) -> str:
        return " ".join(shlex.quote(str(x)) for x in cmd)

    def _tmp_dir(self):
        if self._work_dir:
            self._work_dir.mkdir(parents=True, exist_ok=True)
            return tempfile.TemporaryDirectory(dir=str(self._work_dir))
        return tempfile.TemporaryDirectory()


def _parse_args(argv: Sequence[str]) -> Dict[str, Any]:
    """
    Minimal CLI for backend subprocess integration.
    Example:
      python real_estate_video_generator.py \\
        --images img1.jpg,img2.jpg \\
        --metadata-json '{"price":"€489.000","address":"Belgium","specs":"3 Bed | 1 Bath"}' \\
        --music music.mp3 \\
        --output out.mp4
    """
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument("--images", required=True, help="Comma-separated image paths")
    parser.add_argument("--metadata-json", required=True, help="JSON object with price/address/specs")
    parser.add_argument("--music", default="", help="Optional mp3 path")
    parser.add_argument("--output", required=True, help="Output mp4 path")
    parser.add_argument("--transition", default="fade", help="xfade transition (fade/wipeleft/circleopen/...)")
    parser.add_argument("--ffmpeg", default="ffmpeg", help="ffmpeg binary path")
    args = parser.parse_args(list(argv))

    images = [p for p in (args.images or "").split(",") if p]
    try:
        metadata = json.loads(args.metadata_json)
        if not isinstance(metadata, dict):
            raise ValueError("metadata-json must be an object")
    except Exception as e:
        raise SystemExit(f"Invalid --metadata-json: {e}") from e

    return {
        "images": images,
        "metadata": {k: str(v) for k, v in metadata.items()},
        "music": args.music or None,
        "output": args.output,
        "transition": args.transition,
        "ffmpeg": args.ffmpeg,
    }


if __name__ == "__main__":
    cfg = _parse_args(os.sys.argv[1:])
    gen = RealEstateVideoGenerator(ffmpeg_path=cfg["ffmpeg"])
    gen.generate(
        cfg["images"],
        cfg["metadata"],
        output_path=cfg["output"],
        music_path=cfg["music"],
        transition=cfg["transition"],
    )

