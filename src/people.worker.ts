import type { FaceSample } from "./analysisStore";
export type PersonGroup = {
  id: string;
  hashes: string[];
  box: FaceSample["box"];
};
type Cluster = PersonGroup & { center: number[] };

// Average descriptors incrementally. Never assign two faces in one frame to the same group.
self.onmessage = ({ data }: MessageEvent<Map<string, FaceSample[]>>) => {
  const clusters: Cluster[] = [];
  for (const hash of [...data.keys()].sort()) {
    const faces = data.get(hash)!;
    for (const [index, { vector, box }] of faces.entries()) {
      let nearest: Cluster | undefined;
      let best = 0.5 ** 2;
      for (const group of clusters) {
        if (group.hashes[group.hashes.length - 1] === hash) continue;
        let distance = 0;
        for (let j = 0; j < 128 && distance < best; j++)
          distance += (vector[j] - group.center[j]) ** 2;
        if (distance < best) {
          nearest = group;
          best = distance;
        }
      }
      if (!nearest) {
        clusters.push({
          id: hash + ":" + index,
          hashes: [hash],
          box,
          center: vector.slice(),
        });
        continue;
      }
      nearest.hashes.push(hash);
      for (let j = 0; j < 128; j++)
        nearest.center[j] +=
          (vector[j] - nearest.center[j]) / nearest.hashes.length;
    }
  }
  self.postMessage(
    clusters.map(({ id, hashes, box }) => ({ id, hashes, box })),
  );
};
