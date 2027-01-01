// Apache-2.0, PaddlePaddle PP-OCRv5 mobile ONNX releases. Verify before use.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
const revisions = {
  det: "e6f4fa85f00e168c862bc462aebca69eef9b3d3d",
  rec: "ed152b8b495f84de93cda5709d768548a9127622",
};
function file(kind, ext, hash) {
  const path = "public/ocr-" + kind + "." + ext;
  const verified = (data) =>
    createHash("sha256").update(data).digest("hex") === hash;
  if (existsSync(path) && verified(readFileSync(path)))
    return readFileSync(path);
  const url =
    "https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_" +
    kind +
    "_onnx/resolve/" +
    revisions[kind] +
    "/inference." +
    ext;
  const data = execFileSync("curl", ["-fsSL", "--retry", "3", url], {
    maxBuffer: 24 * 1024 * 1024,
  });
  if (!verified(data)) throw Error("Invalid " + path);
  writeFileSync(path, data);
  return data;
}
mkdirSync("public", { recursive: true });
file(
  "det",
  "onnx",
  "a431985659dc921974177a95adcfbb90fd9e51989a5e04d70d0b75f597b6e61d",
);
file(
  "rec",
  "onnx",
  "da72dc72ca4dc220df0dfde68c1dedc31c58d3e76a25871122e5056227d50092",
);
const yaml = file(
  "rec",
  "yml",
  "5dfeb2777f6d0db8177d8128a8acfcf6e6276dc4ac73ea3bf0dc06d6a5e85d8e",
);
// The pinned dictionary is one scalar per line. Preserve whitespace and flags.
const dict = yaml
  .toString()
  .split("  character_dict:\n")[1]
  .trimEnd()
  .split("\n")
  .map((line) => {
    const value = line.slice(4);
    return value.startsWith("'")
      ? value.slice(1, -1).replaceAll("''", "'")
      : value;
  });
if (dict.length !== 18383 || dict.some((c) => !c))
  throw Error("OCR dictionary");
writeFileSync("public/ocr.json", JSON.stringify(["", ...dict, " "]));
writeFileSync(
  "public/ocr-notice.txt",
  "PP-OCRv5 mobile detection and recognition, PaddlePaddle, Apache License 2.0 (APACHE-2.0.txt). Character dictionary converted from inference.yml.\n" +
    Object.entries(revisions)
      .map(
        ([kind, id]) =>
          "https://huggingface.co/PaddlePaddle/PP-OCRv5_mobile_" +
          kind +
          "_onnx/tree/" +
          id,
      )
      .join("\n"),
);
