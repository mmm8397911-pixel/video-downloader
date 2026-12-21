@echo off
chcp 65001 >nul
pip install -U -r "%~dp0requirements.txt"
python "%~dp0video_downloader.py" %*
