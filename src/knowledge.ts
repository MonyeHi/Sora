export type Concept = {
  id: string;
  uid: string;
  name: string;
  reading: string;
  meaning: string;
  level: string | null;
  threshold: number;
  margin: number;
  kind: string;
  temporal: boolean;
  utility: number;
  offset: number;
  affix: string[];
  links: { uid: string; name: string; type: string }[];
  phrase?: string;
};
export const knowledge = async (): Promise<Concept[]> =>
  (await fetch(import.meta.env.BASE_URL + "kg.json")).json();
export function expand(row: Concept, kg: Concept[]) {
  return row.links
    .slice(0, 5)
    .map((link) => ({ ...link, detail: kg.find((r) => r.uid === link.uid) }));
}
