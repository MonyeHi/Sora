// Interface locale never selects a recognition pack. Only the installed study
// language is imported by the UI and the vision worker.
export const studyPack = {
  language: "ja",
  vocabulary: "kg.json",
  embeddings: "text.bin",
  examples: "examples.json",
  related: "related.json",
  words: "japanese",
  sentences: "sentences",
};
export function asset(path: string) {
  return import.meta.env.BASE_URL + path;
}
export type ExampleLine = [string, string, string, string[]];
export type Usage = { examples: ExampleLine[]; zh: string };
export async function usage() {
  const response = await fetch(asset(studyPack.examples));
  if (!response.ok) throw Error("Missing examples");
  return (await response.json()) as Record<string, Usage>;
}
