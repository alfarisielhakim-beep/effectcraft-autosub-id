import argparse
import os
import sys
from pathlib import Path


BASE_DIR = Path(__file__).resolve().parent
MODELS_DIR = BASE_DIR / "models"
os.environ.setdefault("HF_HOME", str(MODELS_DIR))
os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")


def register_cuda_dlls() -> None:
    """Add pip-installed NVIDIA cuBLAS/cuDNN DLL folders on Windows."""
    if os.name != "nt":
        return
    nvidia_dir = BASE_DIR / ".venv" / "Lib" / "site-packages" / "nvidia"
    if not nvidia_dir.is_dir():
        return
    extra_paths = []
    for bin_dir in nvidia_dir.glob("*/bin"):
        if bin_dir.is_dir():
            s = str(bin_dir)
            extra_paths.append(s)
            try:
                os.add_dll_directory(s)
            except OSError:
                pass
    if extra_paths:
        os.environ["PATH"] = os.pathsep.join(extra_paths) + os.pathsep + os.environ.get("PATH", "")


def format_srt_time(seconds: float) -> str:
    ms = max(0, int(round(seconds * 1000)))
    h, rem = divmod(ms, 3_600_000)
    m, rem = divmod(rem, 60_000)
    s, ms = divmod(rem, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def build_cues(segments, max_words: int, max_pause: float = 0.65):
    """Group word-level timestamps into short CapCut-style subtitle cues."""
    cues = []
    buf = []

    def flush():
        if not buf:
            return
        text = "".join(w.word for w in buf).strip()
        if text:
            start = float(buf[0].start)
            end = max(float(buf[-1].end), start + 0.1)
            cues.append((start, end, text))
        buf.clear()

    for seg in segments:
        words = getattr(seg, "words", None) or []
        if not words:
            text = (seg.text or "").strip()
            if text:
                cues.append((float(seg.start), float(seg.end), text))
            continue

        for w in words:
            token = (w.word or "").strip()
            if not token:
                continue
            if buf and (float(w.start) - float(buf[-1].end)) > max_pause:
                flush()
            buf.append(w)
            if len(buf) >= max_words or token[-1] in ".?!":
                flush()
        flush()

    return cues


def write_srt(cues, out_path: Path) -> None:
    lines = []
    for idx, (start, end, text) in enumerate(cues, start=1):
        lines.append(f"{idx}\n{format_srt_time(start)} --> {format_srt_time(end)}\n{text}\n")
    out_path.write_text("\n".join(lines), encoding="utf-8")


def load_model(model_name: str, device: str):
    from faster_whisper import WhisperModel

    MODELS_DIR.mkdir(parents=True, exist_ok=True)
    if device == "auto":
        try:
            return WhisperModel(
                model_name,
                device="cuda",
                compute_type="int8_float16",
                download_root=str(MODELS_DIR),
            ), "cuda"
        except Exception as err:
            print(f"[warn] CUDA unavailable ({err}), falling back to CPU", file=sys.stderr)
            return WhisperModel(
                model_name,
                device="cpu",
                compute_type="int8",
                download_root=str(MODELS_DIR),
            ), "cpu"
    compute = "int8_float16" if device == "cuda" else "int8"
    return WhisperModel(
        model_name,
        device=device,
        compute_type=compute,
        download_root=str(MODELS_DIR),
    ), device


def main() -> int:
    parser = argparse.ArgumentParser(description="Auto-transcribe video/audio to Indonesian SRT.")
    parser.add_argument("input", help="Path to video or audio file")
    parser.add_argument("--max-words", type=int, default=4, help="Max words per subtitle cue")
    parser.add_argument("--language", default="id", help="Language code ('id' or 'auto')")
    parser.add_argument("--model", default="large-v3-turbo", help="Whisper model name")
    parser.add_argument("--device", default="auto", choices=["auto", "cuda", "cpu"])
    parser.add_argument("--srt-out", default="", help="Output .srt path (default: next to input)")
    args = parser.parse_args()

    in_path = Path(args.input).resolve()
    if not in_path.is_file():
        print(f"ERROR: Input file not found: {in_path}", file=sys.stderr)
        return 1

    out_path = Path(args.srt_out).resolve() if args.srt_out else in_path.with_suffix(".srt")
    max_words = max(1, args.max_words)
    lang = None if args.language.lower() == "auto" else args.language

    register_cuda_dlls()
    model, used_device = load_model(args.model, args.device)
    print(f"[info] Model={args.model} Device={used_device} Lang={lang or 'auto'}", file=sys.stderr)

    segments, info = model.transcribe(
        str(in_path),
        language=lang,
        word_timestamps=True,
        vad_filter=True,
        beam_size=5,
    )
    cues = build_cues(segments, max_words=max_words)
    write_srt(cues, out_path)

    print(f"[info] Detected={info.language} ({info.language_probability:.2f}) Cues={len(cues)}", file=sys.stderr)
    print(f"SRT_OUT:{out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
