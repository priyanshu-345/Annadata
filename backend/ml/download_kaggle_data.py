"""
Download a real crop leaf disease dataset from Kaggle (PlantVillage).

Prerequisites:
1. Create a Kaggle account & generate API token:
   Kaggle -> Settings -> API -> "Create New Token" -> downloads kaggle.json
2. Place kaggle.json at:
   Windows: C:\\Users\\<YOU>\\.kaggle\\kaggle.json
   Linux/macOS: ~/.kaggle/kaggle.json
   (OR set KAGGLE_USERNAME and KAGGLE_KEY environment variables)
3. Install dependencies:
   pip install -r ml/requirements.txt

Usage:
   python ml/download_kaggle_data.py
"""

from pathlib import Path
import os
import subprocess
import sys

DATASET_SLUG = os.environ.get("KAGGLE_DATASET", "emmarex/plantdisease")
OUTPUT_DIR = Path(__file__).parent / "data" / "raw"


def has_kaggle_credentials() -> bool:
    if os.environ.get("KAGGLE_USERNAME") and os.environ.get("KAGGLE_KEY"):
        return True
    kaggle_json = Path.home() / ".kaggle" / "kaggle.json"
    return kaggle_json.is_file()


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    if not has_kaggle_credentials():
        print("=" * 68)
        print("Kaggle API credentials NOT found.")
        print("Expected file:", Path.home() / ".kaggle" / "kaggle.json")
        print("Or env vars: KAGGLE_USERNAME and KAGGLE_KEY")
        print("\nHow to get credentials:")
        print("1. Sign in at https://www.kaggle.com/settings/api")
        print("2. Click 'Create New Token' to download kaggle.json")
        print("3. Save it to", Path.home() / ".kaggle" / "kaggle.json")
        print("4. Re-run: python ml/download_kaggle_data.py")
        print("=" * 68)
        sys.exit(1)

    print(f"Downloading dataset '{DATASET_SLUG}' into {OUTPUT_DIR} ...")
    try:
        import kagglehub  # type: ignore

        path = kagglehub.dataset_download(DATASET_SLUG)
        print(f"Downloaded successfully via kagglehub to: {path}")
        print(f"Pass --data-dir \"{path}\" to ml/train_disease_model.py")
        return
    except ImportError:
        pass

    cmd = [
        sys.executable,
        "-m",
        "kaggle",
        "datasets",
        "download",
        "-d",
        DATASET_SLUG,
        "-p",
        str(OUTPUT_DIR),
        "--unzip",
    ]
    result = subprocess.run(cmd, check=False)
    if result.returncode != 0:
        print("Download failed. Verify dataset slug and Kaggle license acceptance.")
        sys.exit(result.returncode)
    print(f"Download complete! Extracted to {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
