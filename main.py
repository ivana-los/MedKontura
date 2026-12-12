"""Usage: python run.py <dicom_folder> <organ>"""
import json
import logging
import sys

from ai.segmentation.segmentation_pipeline import generate_segmentation
from ai.utils.visualization import save_overlay

if __name__ == "__main__":

    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s")
    scan, organ = sys.argv[1], sys.argv[2]
    result = generate_segmentation(scan, organ)
    with open(f"{organ}.json", "w") as f:
        json.dump(result, f)
    print(result["status"], result.get("message", ""))
    if result["status"] == "generated":
        save_overlay(scan, result, f"{organ}.png")
