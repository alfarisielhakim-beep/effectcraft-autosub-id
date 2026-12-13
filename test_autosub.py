import tempfile
from pathlib import Path
from types import SimpleNamespace

import transcribe as t


def test_format_srt_time():
    assert t.format_srt_time(0) == "00:00:00,000"
    assert t.format_srt_time(65.432) == "00:01:05,432"
    assert t.format_srt_time(3661.999) == "01:01:01,999"


def test_build_cues_splits_by_words_punctuation_and_pause():
    words = [
        SimpleNamespace(start=0.0, end=0.3, word=" Halo"),
        SimpleNamespace(start=0.3, end=0.6, word=" semua."),
        SimpleNamespace(start=0.7, end=1.0, word=" Ini"),
        SimpleNamespace(start=1.0, end=1.3, word=" tes"),
        SimpleNamespace(start=1.3, end=1.6, word=" subtitle"),
        SimpleNamespace(start=1.6, end=1.9, word=" otomatis"),
        SimpleNamespace(start=1.9, end=2.2, word=" bahasa"),
        SimpleNamespace(start=3.5, end=3.9, word=" Indonesia"),
    ]
    seg = SimpleNamespace(start=0.0, end=3.9, text="", words=words)
    cues = t.build_cues([seg], max_words=4)
    assert len(cues) == 4, f"Expected 4 cues, got {cues}"
    assert cues[0][2] == "Halo semua."
    assert cues[1][2] == "Ini tes subtitle otomatis"
    assert cues[2][2] == "bahasa"
    assert cues[3][2] == "Indonesia"


def test_write_srt():
    with tempfile.TemporaryDirectory() as td:
        p = Path(td) / "out.srt"
        t.write_srt([(0.5, 1.5, "Halo dunia")], p)
        txt = p.read_text(encoding="utf-8")
        assert "00:00:00,500 --> 00:00:01,500" in txt
        assert "Halo dunia" in txt


if __name__ == "__main__":
    test_format_srt_time()
    test_build_cues_splits_by_words_punctuation_and_pause()
    test_write_srt()
    print("UNIT_TESTS_OK")
