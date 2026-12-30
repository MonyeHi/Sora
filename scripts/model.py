import torch, open_clip, os, hashlib
from pathlib import Path
from timm.utils import reparameterize_model

torch.set_num_threads(2)


def load():
    path = Path(os.environ.get("WEIGHTS", "/tmp/s0.pt"))
    assert (
        hashlib.file_digest(path.open("rb"), "sha256").hexdigest()
        == "bc3bc861baa680df2f9e3dc1aa0acbe5a21af21032df385026dda70c33505aa6"
    )
    open_clip.add_model_config(Path("scripts/MobileCLIP2-S0.json"))
    model, _, prep = open_clip.create_model_and_transforms(
        "MobileCLIP2-S0",
        pretrained=str(path),
        image_mean=(0, 0, 0),
        image_std=(1, 1, 1),
    )
    return model.eval(), prep


if __name__ == "__main__":
    import onnxruntime as ort, numpy as np

    model, prep = load()
    print(prep)
    image = torch.rand(1, 3, 256, 256)
    with torch.no_grad():
        ref = model.visual(image).numpy()
        visual = reparameterize_model(model.visual).eval()
        path = "public/image.onnx"
        torch.onnx.export(
            visual,
            image,
            path,
            input_names=["image"],
            output_names=["features"],
            opset_version=17,
            dynamo=False,
        )
        actual = ort.InferenceSession(path).run(None, {"image": image.numpy()})[0]
        print("Max abs difference", abs(actual - ref).max())
        np.testing.assert_allclose(actual, ref, atol=0.0001, rtol=0.0001)
