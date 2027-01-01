import { asset, studyPack } from "./pack.ts";
export type Concept = {
  id?: string;
  uid: string;
  name: string;
  english: string;
  englishRank?: number;
  reading: string;
  meaning: string;
  level: string | null;
  threshold: number;
  margin: number;
  kind: string;
  temporal: boolean;
  utility: number;
  offset?: number;
  affix: string[];
  links: { uid: string; name: string; type?: string }[];
  phrase?: string;
};
export const knowledge = async (): Promise<Concept[]> =>
  (await fetch(asset(studyPack.vocabulary))).json();
export function expand(row: Concept, kg: Concept[]) {
  return row.links
    .slice(0, 5)
    .map((link) => ({ ...link, detail: kg.find((r) => r.uid === link.uid) }));
}
