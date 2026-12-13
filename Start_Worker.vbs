Set FSO = CreateObject("Scripting.FileSystemObject")
BaseDir = FSO.GetParentFolderName(WScript.ScriptFullName)
Set WshShell = CreateObject("WScript.Shell")
WshShell.Run """" & BaseDir & "\.venv\Scripts\pythonw.exe"" """ & BaseDir & "\worker.py""", 0, False
