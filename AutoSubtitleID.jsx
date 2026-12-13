// Auto Subtitle Indonesia — ScriptUI Panel for EffectCraft
// Communicates via file bridge (D:\effectcraft-autosub\jobs) with local Whisper worker.

(function (thisObj) {
    var JOBS_DIR = "D:\\effectcraft-autosub\\jobs";
    var DEFAULT_MODEL = "large-v3-turbo";

    function sleepMs(ms) {
        var target = new Date().getTime() + ms;
        if (typeof $ !== "undefined" && typeof $.sleep === "function") {
            try { $.sleep(ms); } catch (e) {}
        }
        while (new Date().getTime() < target) {}
    }

    function escapeJson(s) {
        return String(s)
            .replace(/\\/g, "\\\\")
            .replace(/"/g, '\\"')
            .replace(/\r/g, "\\r")
            .replace(/\n/g, "\\n");
    }

    function parseSrtTime(ts) {
        var m = ts.match(/(\d+):(\d+):(\d+)[,.](\d+)/);
        if (!m) return 0;
        return parseInt(m[1], 10) * 3600 +
               parseInt(m[2], 10) * 60 +
               parseInt(m[3], 10) +
               parseInt(m[4], 10) / 1000.0;
    }

    function parseSrt(content) {
        var blocks = content.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split(/\n\s*\n/);
        var cues = [];
        for (var i = 0; i < blocks.length; i++) {
            var lines = blocks[i].replace(/^\s+|\s+$/g, "").split("\n");
            if (lines.length < 2) continue;
            var timeIdx = lines[0].indexOf("-->") !== -1 ? 0 : 1;
            if (timeIdx >= lines.length || lines[timeIdx].indexOf("-->") === -1) continue;
            var parts = lines[timeIdx].split("-->");
            var start = parseSrtTime(parts[0]);
            var end = parseSrtTime(parts[1]);
            var text = lines.slice(timeIdx + 1).join("\n").replace(/^\s+|\s+$/g, "");
            if (text.length > 0) {
                cues.push({ start: start, end: end, text: text });
            }
        }
        return cues;
    }

    function readTextFile(filePath) {
        var f = new File(filePath);
        if (!f.exists) return null;
        f.encoding = "UTF-8";
        if (!f.open("r")) return null;
        var text = f.read();
        f.close();
        return text;
    }

    function writeTextFile(filePath, content) {
        var f = new File(filePath);
        f.encoding = "UTF-8";
        if (!f.open("w")) return false;
        var ok = f.write(content);
        f.close();
        return ok !== false;
    }

    function removeFileQuiet(filePath) {
        try {
            var f = new File(filePath);
            if (f.exists) f.remove();
        } catch (e) {}
    }

    function getActiveComp() {
        var comp = app.project ? app.project.activeItem : null;
        if (!comp || !(comp instanceof CompItem)) {
            alert("Buka Composition dulu di EffectCraft sebelum generate/import subtitle.");
            return null;
        }
        return comp;
    }

    function getSelectedMediaInfo(comp) {
        if (comp.selectedLayers && comp.selectedLayers.length > 0) {
            var layer = comp.selectedLayers[0];
            if (layer.source && layer.source.file) {
                return {
                    path: layer.source.file.fsName,
                    offset: layer.startTime || 0,
                    name: layer.name
                };
            }
        }
        return null;
    }

    function createSubtitleLayer(comp, cues, timeOffset, layerName) {
        if (!cues || cues.length === 0) {
            alert("Tidak ada teks subtitle yang terdeteksi.");
            return;
        }

        app.beginUndoGroup("Auto Subtitle ID");
        try {
            var fontSize = Math.round(comp.height * 0.052);
            var pos = [comp.width / 2, comp.height * 0.82];
            var prefix = layerName ? (layerName + " ") : "Sub ";

            // Create in reverse so segment 1 ends up at the top of the layer stack
            for (var i = cues.length - 1; i >= 0; i--) {
                var tStart = cues[i].start + timeOffset;
                var tEnd = cues[i].end + timeOffset;
                if (tEnd <= 0) continue;
                if (tStart < 0) tStart = 0;

                var textLayer = comp.layers.addText(cues[i].text);
                textLayer.name = prefix + (i + 1) + ": " + cues[i].text.slice(0, 20);
                textLayer.inPoint = tStart;
                textLayer.outPoint = tEnd;

                try {
                    var sourceTextProp = textLayer.property("ADBE Text Properties").property("ADBE Text Document");
                    var doc = sourceTextProp.value;
                    try { doc.applyStroke = false; } catch (e1) {}
                    try { doc.strokeWidth = 0; } catch (e2) {}
                    try { doc.fontSize = fontSize; } catch (e3) {}
                    try { doc.fillColor = [1, 1, 1]; } catch (e4) {}
                    try { doc.font = "Poppins-Bold"; } catch (e5) {
                        try { doc.font = "Poppins"; } catch (e6) {}
                    }
                    try { doc.justification = ParagraphJustification.CENTER_JUSTIFY; } catch (e7) {}
                    sourceTextProp.setValue(doc);
                } catch (styleErr) {}

                try {
                    var posProp = textLayer.property("ADBE Transform Group").property("ADBE Position");
                    posProp.setValue(pos);
                } catch (posErr) {}
            }
        } finally {
            app.endUndoGroup();
        }
    }

    function buildUI(obj) {
        var win = (obj instanceof Panel)
            ? obj
            : new Window("palette", "Auto Subtitle ID", undefined, { resizeable: true });

        win.orientation = "column";
        win.alignChildren = ["fill", "top"];
        win.spacing = 8;
        win.margins = 10;

        var rowWords = win.add("group");
        rowWords.orientation = "row";
        rowWords.alignChildren = ["left", "center"];
        rowWords.add("statictext", undefined, "Maks kata/baris:");
        var wordsInput = rowWords.add("edittext", undefined, "4");
        wordsInput.characters = 4;

        var rowLang = win.add("group");
        rowLang.orientation = "row";
        rowLang.alignChildren = ["left", "center"];
        rowLang.add("statictext", undefined, "Bahasa:");
        var langDrop = rowLang.add("dropdownlist", undefined, ["Indonesia (id)", "Auto-detect"]);
        langDrop.selection = 0;

        var btnGen = win.add("button", undefined, "Generate Subtitle");
        var btnImport = win.add("button", undefined, "Import .srt");
        var rowStyle = win.add("group");
        rowStyle.orientation = "row";
        rowStyle.alignChildren = ["fill", "center"];
        var btnCopyStyle = rowStyle.add("button", undefined, "Copy Style");
        var btnPasteStyle = rowStyle.add("button", undefined, "Paste Style");
        var statusTxt = win.add("statictext", undefined, "Pilih layer video/audio lalu klik Generate.", { multiline: true });
        var copiedStyle = null;
        statusTxt.preferredSize = [220, 36];

        btnGen.onClick = function () {
            var comp = getActiveComp();
            if (!comp) return;

            var media = getSelectedMediaInfo(comp);
            var mediaPath = "";
            var timeOffset = 0;
            var baseName = "Subtitle ID";

            if (media) {
                mediaPath = media.path;
                timeOffset = media.offset;
                baseName = "Sub - " + media.name;
            } else {
                var picked = File.openDialog("Pilih file video / audio");
                if (!picked) return;
                mediaPath = picked.fsName;
            }

            var maxWords = parseInt(wordsInput.text, 10);
            if (isNaN(maxWords) || maxWords < 1) maxWords = 4;
            var langCode = (langDrop.selection && langDrop.selection.index === 1) ? "auto" : "id";
            var srtPath = mediaPath.replace(/\.[^.\\/]+$/, "") + ".srt";

            var jobId = "job_" + new Date().getTime();
            var reqPath = JOBS_DIR + "\\" + jobId + ".req";
            var donePath = JOBS_DIR + "\\" + jobId + ".done";
            var errPath = JOBS_DIR + "\\" + jobId + ".err";

            var payload = "{" +
                '"mediaPath":"' + escapeJson(mediaPath) + '",' +
                '"srtPath":"' + escapeJson(srtPath) + '",' +
                '"maxWords":' + maxWords + ',' +
                '"language":"' + escapeJson(langCode) + '",' +
                '"model":"' + escapeJson(DEFAULT_MODEL) + '"' +
            "}";

            if (!writeTextFile(reqPath, payload)) {
                statusTxt.text = "Gagal menulis job file.";
                alert(
                    "Tidak bisa menulis file ke " + JOBS_DIR + "\n\n" +
                    "Pastikan sudah centang:\n" +
                    "Settings > Scripting & Expressions > Allow Scripts to Write Files and Access Network"
                );
                return;
            }

            statusTxt.text = "Memproses audio dengan Whisper (RTX GPU)...";
            try { win.update(); } catch (e) {}

            var timeoutMs = 180000;
            var startMs = new Date().getTime();
            var finished = false;
            var hasErr = false;

            while ((new Date().getTime() - startMs) < timeoutMs) {
                if (new File(donePath).exists) {
                    finished = true;
                    break;
                }
                if (new File(errPath).exists) {
                    hasErr = true;
                    break;
                }
                sleepMs(400);
            }

            if (hasErr) {
                var errMsg = readTextFile(errPath) || "Unknown worker error";
                removeFileQuiet(errPath);
                removeFileQuiet(reqPath);
                statusTxt.text = "Gagal transkripsi.";
                alert("Whisper error:\n" + errMsg);
                return;
            }

            if (!finished) {
                removeFileQuiet(reqPath);
                statusTxt.text = "Timeout menunggu worker.";
                alert(
                    "Worker Whisper tidak merespons.\n" +
                    "Pastikan D:\\effectcraft-autosub\\Start_Worker.vbs sudah berjalan."
                );
                return;
            }

            removeFileQuiet(donePath);

            var srtText = readTextFile(srtPath);
            if (srtText === null) {
                statusTxt.text = "File .srt tidak ditemukan.";
                alert("Selesai tapi file .srt tidak ditemukan di: " + srtPath);
                return;
            }

            var cues = parseSrt(srtText);
            createSubtitleLayer(comp, cues, timeOffset, baseName);
            statusTxt.text = "Selesai! " + cues.length + " segmen. SRT tersimpan di samping video.";
        };

        btnImport.onClick = function () {
            var comp = getActiveComp();
            if (!comp) return;

            var media = getSelectedMediaInfo(comp);
            var timeOffset = media ? media.offset : 0;
            var picked = File.openDialog("Pilih file subtitle (.srt)", "*.srt");
            if (!picked) return;

            var srtText = readTextFile(picked.fsName);
            if (srtText === null) {
                alert("Gagal membaca file .srt: " + picked.fsName);
                return;
            }

            var cues = parseSrt(srtText);
            createSubtitleLayer(comp, cues, timeOffset, "Sub - " + picked.name);
            statusTxt.text = "Imported " + cues.length + " segmen dari " + picked.name;
        };

        function cloneColor(c) {
            if (!c || c.length < 3) return undefined;
            return [Number(c[0]), Number(c[1]), Number(c[2])];
        }

        btnCopyStyle.onClick = function () {
            var comp = getActiveComp();
            if (!comp) return;
            var sel = comp.selectedLayers;
            if (!sel || sel.length === 0) {
                alert("Pilih 1 text layer yang style-nya mau dicopy.");
                return;
            }
            var srcLayer = sel[0];
            var srcGroup = srcLayer.property("ADBE Text Properties");
            if (!srcGroup) {
                alert("Layer yang dipilih bukan Text Layer.");
                return;
            }
            var d = srcGroup.property("ADBE Text Document").value;
            copiedStyle = {
                name: srcLayer.name,
                font: d.font,
                fontSize: d.fontSize,
                fillColor: cloneColor(d.fillColor),
                applyFill: d.applyFill,
                applyStroke: d.applyStroke,
                strokeColor: cloneColor(d.strokeColor),
                strokeWidth: d.strokeWidth,
                strokeOverFill: d.strokeOverFill,
                tracking: d.tracking,
                leading: d.leading,
                justification: d.justification,
                pos: null,
                scale: null
            };
            try {
                var tx = srcLayer.property("ADBE Transform Group");
                copiedStyle.pos = tx.property("ADBE Position").value;
                copiedStyle.scale = tx.property("ADBE Scale").value;
            } catch (e) {}

            statusTxt.text = "Copied: " + srcLayer.name + " (stroke=" + Boolean(copiedStyle.applyStroke) + ")";
        };

        btnPasteStyle.onClick = function () {
            if (!copiedStyle) {
                alert("Klik 'Copy Style' dulu dari 1 text layer.");
                return;
            }
            var comp = getActiveComp();
            if (!comp) return;
            var sel = comp.selectedLayers;
            if (!sel || sel.length === 0) {
                alert("Pilih text layer tujuan yang mau diubah style-nya.");
                return;
            }

            app.beginUndoGroup("Paste Subtitle Style");
            var updated = 0;
            try {
                for (var i = 0; i < sel.length; i++) {
                    var dstGroup = sel[i].property("ADBE Text Properties");
                    if (!dstGroup) continue;
                    var dstProp = dstGroup.property("ADBE Text Document");
                    var dstDoc = dstProp.value;

                    try { if (copiedStyle.font !== undefined) dstDoc.font = copiedStyle.font; } catch (e) {}
                    try { if (copiedStyle.fontSize !== undefined) dstDoc.fontSize = copiedStyle.fontSize; } catch (e) {}
                    try { if (copiedStyle.applyFill !== undefined) dstDoc.applyFill = copiedStyle.applyFill; } catch (e) {}
                    try { if (copiedStyle.fillColor !== undefined) dstDoc.fillColor = copiedStyle.fillColor; } catch (e) {}
                    if (copiedStyle.applyStroke) {
                        try { dstDoc.applyStroke = true; } catch (e) {}
                        try { if (copiedStyle.strokeColor !== undefined) dstDoc.strokeColor = copiedStyle.strokeColor; } catch (e) {}
                        try { if (copiedStyle.strokeWidth !== undefined) dstDoc.strokeWidth = copiedStyle.strokeWidth; } catch (e) {}
                        try { if (copiedStyle.strokeOverFill !== undefined) dstDoc.strokeOverFill = copiedStyle.strokeOverFill; } catch (e) {}
                    } else {
                        try { dstDoc.strokeWidth = 0; } catch (e) {}
                        try { dstDoc.applyStroke = false; } catch (e) {}
                    }
                    try { if (copiedStyle.tracking !== undefined) dstDoc.tracking = copiedStyle.tracking; } catch (e) {}
                    try { if (copiedStyle.leading !== undefined) dstDoc.leading = copiedStyle.leading; } catch (e) {}
                    try { if (copiedStyle.justification !== undefined) dstDoc.justification = copiedStyle.justification; } catch (e) {}
                    dstProp.setValue(dstDoc);

                    try {
                        var dstTx = sel[i].property("ADBE Transform Group");
                        if (copiedStyle.pos !== null) dstTx.property("ADBE Position").setValue(copiedStyle.pos);
                        if (copiedStyle.scale !== null) dstTx.property("ADBE Scale").setValue(copiedStyle.scale);
                    } catch (dstTxErr) {}
                    updated++;
                }
            } finally {
                app.endUndoGroup();
            }

            statusTxt.text = "Paste Style ke " + updated + " layer (stroke=" + Boolean(copiedStyle.applyStroke) + ").";
        };

        win.layout.layout(true);
        win.onResizing = win.onResize = function () { this.layout.resize(); };

        if (win instanceof Window) {
            win.center();
            win.show();
        }
    }

    buildUI(thisObj);
})(this);
