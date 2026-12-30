"""Verify shipped SigLIP2 vision ONNX loads and output shape."""
import numpy as np, onnxruntime as ort
s=ort.InferenceSession("public/image.onnx",providers=["CPUExecutionProvider"])
print([(i.name,i.shape,i.type) for i in s.get_inputs()],[(o.name,o.shape) for o in s.get_outputs()])
y=s.run(["pooler_output"],{"pixel_values":np.zeros((1,3,256,256),dtype=np.float32)})[0]
print(y.shape,float(np.linalg.norm(y)))
assert y.shape==(1,768)
