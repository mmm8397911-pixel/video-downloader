#!/bin/sh
pip3 install -U -r "$(dirname "$0")/requirements.txt"
python3 "$(dirname "$0")/video_downloader.py" "$@"
