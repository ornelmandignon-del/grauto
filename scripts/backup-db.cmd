@echo off
rem Sauvegarde quotidienne de la base GRAUTOMOBILE.
rem Appele par la tâche planifiée Windows « GrautoBackupBase ».
cd /d "%~dp0.."
if not exist "backups" mkdir "backups"
node scripts\backup-db.mjs >> "backups\backup.log" 2>&1
