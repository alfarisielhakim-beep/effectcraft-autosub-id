import json
import sys
import time
import traceback
from pathlib import Path

import transcribe

BASE_DIR = Path(__file__).resolve().parent
JOBS_DIR = BASE_DIR / "jobs"
PID_FILE = JOBS_DIR / "worker.pid"


def process_job(req_path: Path, model_cache: dict) -> None:
    done_path = req_path.with_suffix(".done")
    err_path = req_path.with_suffix(".err")
    try:
        data = json.loads(req_path.read_text(encoding="utf-8-sig"))
        in_path = Path(data["mediaPath"]).resolve()
        if not in_path.is_file():
            raise FileNotFoundError(f"File tidak ditemukan: {in_path}")

        srt_out = Path(data["srtPath"]).resolve() if data.get("srtPath") else in_path.with_suffix(".srt")
        max_words = max(1, int(data.get("maxWords", 4)))
        lang_raw = str(data.get("language", "id")).lower()
        lang = None if lang_raw == "auto" else lang_raw
        model_name = data.get("model", "large-v3-turbo")

        if model_name not in model_cache:
            transcribe.register_cuda_dlls()
            model, used_device = transcribe.load_model(model_name, "auto")
            model_cache[model_name] = (model, used_device)
        else:
            model, used_device = model_cache[model_name]

        segments, _info = model.transcribe(
            str(in_path),
            language=lang,
            word_timestamps=True,
            vad_filter=True,
            beam_size=5,
        )
        cues = transcribe.build_cues(segments, max_words=max_words)
        transcribe.write_srt(cues, srt_out)

        done_path.write_text(
            json.dumps({"srtPath": str(srt_out), "cues": len(cues), "device": used_device}),
            encoding="utf-8",
        )
    except Exception as exc:
        err_path.write_text(f"{exc}\n{traceback.format_exc()}", encoding="utf-8")
    finally:
        try:
            req_path.unlink(missing_ok=True)
        except OSError:
            pass


def main() -> int:
    JOBS_DIR.mkdir(parents=True, exist_ok=True)
    import os
    PID_FILE.write_text(str(os.getpid()), encoding="utf-8")

    model_cache: dict = {}
    while True:
        for req_path in sorted(JOBS_DIR.glob("*.req")):
            process_job(req_path, model_cache)
        time.sleep(0.4)


if __name__ == "__main__":
    raise SystemExit(main())
