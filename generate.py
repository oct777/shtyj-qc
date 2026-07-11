import json
import re
from pathlib import Path

ROOT = Path(__file__).parent
QC_FOLDER = ROOT / "qc"

IMAGE_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".gif",
}


def natural_sort_key(filename: str):
    parts = re.split(r"(\d+)", filename.lower())

    return [
        (0, int(part)) if part.isdigit() else (1, part)
        for part in parts
    ]


def generate_photo_lists():
    if not QC_FOLDER.exists():
        print("The qc folder does not exist.")
        return

    generated_count = 0

    for product_folder in QC_FOLDER.iterdir():
        if not product_folder.is_dir():
            continue

        for category_folder in product_folder.iterdir():
            if not category_folder.is_dir():
                continue

            photos = [
                file.name
                for file in category_folder.iterdir()
                if file.is_file()
                and file.suffix.lower() in IMAGE_EXTENSIONS
            ]

            photos.sort(key=natural_sort_key)

            output_file = category_folder / "photos.json"

            with output_file.open("w", encoding="utf-8") as file:
                json.dump(
                    photos,
                    file,
                    indent=2,
                    ensure_ascii=False
                )

            print(
                f"Generated {output_file.relative_to(ROOT)} "
                f"with {len(photos)} photos."
            )

            generated_count += 1

    print(
        f"\nFinished. Generated {generated_count} photo lists."
    )


if __name__ == "__main__":
    generate_photo_lists()
