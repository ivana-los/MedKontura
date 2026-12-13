"""Saves a PNG with contours over CT slices for visual inspection."""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import SimpleITK as sitk

from ai.preprocessing.dicom_reader import read_dicom_series
from ai.preprocessing.image_normalizer import apply_window


def save_overlay(scan_path: str, result: dict, out_png: str = "overlay.png", n: int = 6):
    volume = sitk.GetArrayFromImage(read_dicom_series(scan_path).image)
    slices = sorted({c["slice_index"] for c in result["contours"]})
    if not slices:
        raise ValueError("No contours to show")
    picks = [slices[int((i + 0.5) * len(slices) / n)] for i in range(n)]
    if "lung" in result["organ"]:
        window = (-600, 1500)
    elif result["organ"] == "brain":
        window = (40, 80)       # narrow brain window
    else:
        window = (40, 400)

    fig, axes = plt.subplots(2, (n + 1) // 2, figsize=(15, 10))
    for ax in axes.flat:
        ax.axis("off")
    for ax, k in zip(axes.flat, picks):
        ax.imshow(apply_window(volume[k], *window), cmap="gray")
        for c in result["contours"]:
            if c["slice_index"] == k:
                xs, ys = zip(*c["points"])
                ax.plot(xs, ys, color="lime", linewidth=1)
        ax.set_title(f"{result['organ']} - slice {k}")
    fig.tight_layout()
    fig.savefig(out_png, dpi=120)
    plt.close(fig)
