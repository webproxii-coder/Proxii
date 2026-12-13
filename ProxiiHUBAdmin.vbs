Set shell = CreateObject("WScript.Shell")
projectDir = CreateObject("Scripting.FileSystemObject").GetParentFolderName(WScript.ScriptFullName)
pythonw = projectDir & "\desktop_app\.venv\Scripts\pythonw.exe"
mainFile = projectDir & "\ProxiiHUBAdmin.pyw"
shell.Run Chr(34) & pythonw & Chr(34) & " " & Chr(34) & mainFile & Chr(34), 0, False
