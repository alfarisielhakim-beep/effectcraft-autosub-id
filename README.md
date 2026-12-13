# EffectCraft Auto Subtitle (Indonesia)

Plugin ScriptUI Panel (`AutoSubtitleID.jsx`) untuk EffectCraft yang menghasilkan subtitle otomatis Bahasa Indonesia secara offline menggunakan `faster-whisper` (`large-v3-turbo`), mirip auto-caption CapCut.

## Fitur
- 1-klik generate subtitle langsung dari layer video/audio yang dipilih di timeline EffectCraft.
- Subtitle otomatis terpecah per segmen (default maks 4 kata/baris) menjadi Text Layer terpisah.
- Default font **Poppins** (`Poppins-Bold`) dengan stroke nonaktif.
- Mendukung `Import .srt` dan `Copy Style` / `Paste Style` antar layer subtitle.
- Berjalan di GPU NVIDIA (CUDA) dengan fallback otomatis ke CPU.

## Cara Pakai di Device Baru
1. Clone repository ini (disarankan di drive selain `C:\`, misalnya `D:\effectcraft-autosub`).
2. Jalankan `setup.bat` (klik dua kali). Script akan otomatis:
   - Menyiapkan `uv`, Python 3.12, dan environment `.venv` di dalam folder repo.
   - Menginstall `faster-whisper` + library CUDA.
   - Menginstall font Poppins.
   - Memasang `AutoSubtitleID.jsx` ke `%APPDATA%\EffectCraft\Scripts\ScriptUI Panels\`.
   - Mengaktifkan `allowScriptsWriteFiles` di EffectCraft `prefs.json` (jika sudah ada).
   - Menjalankan background worker dan menambahkannya ke Windows Startup.
3. Buka EffectCraft -> menu **Window** -> **AutoSubtitleID.jsx**.
