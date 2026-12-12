import torch


def get_device() -> str:
    """Return the TotalSegmentator device string: 'gpu' or 'cpu'."""
    return "gpu" if torch.cuda.is_available() else "cpu"


if __name__ == "__main__":
    print("PyTorch:", torch.__version__, "| built for CUDA:", torch.version.cuda)
    print("CUDA available:", torch.cuda.is_available())
    if torch.cuda.is_available():
        p = torch.cuda.get_device_properties(0)
        print(f"GPU: {p.name}, {p.total_memory / 1e9:.1f} GB")
        x = torch.rand(100, 100, device="cuda")
        print("Test computation OK:", float((x @ x).sum()) > 0)
