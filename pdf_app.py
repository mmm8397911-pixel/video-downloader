"""نسخة «مبروك لتحويل الصور بي دي إف» — تحويل الصور لـ PDF بس (للمتجر)."""
import os

os.environ["MABROUK_PDF_ONLY"] = "1"

import video_downloader  # noqa: E402

if __name__ == "__main__":
    video_downloader.run_gui()
