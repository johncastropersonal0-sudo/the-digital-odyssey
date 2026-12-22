// Downloads the three rock scans (Poly Haven, CC0) for the GitHub Pages build and packs each into
// one .glb file. If one cannot be fetched the site still works: it draws a simpler rock instead.
import { mkdir, writeFile } from "node:fs/promises";

const OUT = "public/models";
const ROCKS = ["boulder_01", "rock_07", "rock_face_02"];
const headers = { "User-Agent": "the-digital-odyssey portfolio build" };

async function get(url) {
  const answer = await fetch(url, { headers });
  if (!answer.ok) throw new Error(`${answer.status} for ${url}`);
  return answer;
}

const pad = (buffer, fill) =>
  Buffer.concat([buffer, Buffer.alloc((4 - (buffer.length % 4)) % 4, fill)]);

async function pack(id) {
  const files = await (await get(`https://api.polyhaven.com/files/${id}`)).json();
  const { url, include } = files.gltf["1k"].gltf;
  const gltf = await (await get(url)).json();
  const parts = [];
  let length = 0;
  const add = async (uri) => {
    const bytes = pad(Buffer.from(await (await get(include[uri].url)).arrayBuffer()), 0);
    const at = length;
    parts.push(bytes);
    length += bytes.length;
    return { at, length: bytes.length };
  };
  const starts = [];
  for (const buffer of gltf.buffers) starts.push((await add(decodeURI(buffer.uri))).at);
  for (const view of gltf.bufferViews) {
    view.byteOffset = (view.byteOffset ?? 0) + starts[view.buffer];
    view.buffer = 0;
  }
  for (const image of gltf.images ?? []) {
    const { at, length: byteLength } = await add(decodeURI(image.uri));
    image.mimeType ??= image.uri.endsWith(".png") ? "image/png" : "image/jpeg";
    delete image.uri;
    image.bufferView = gltf.bufferViews.push({ buffer: 0, byteOffset: at, byteLength }) - 1;
  }
  gltf.buffers = [{ byteLength: length }];
  const json = pad(Buffer.from(JSON.stringify(gltf)), 0x20);
  const chunk = (size, type) => {
    const head = Buffer.alloc(8);
    head.writeUInt32LE(size, 0);
    head.writeUInt32LE(type, 4);
    return head;
  };
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(12 + 8 + json.length + 8 + length, 8);
  const glb = Buffer.concat([
    head,
    chunk(json.length, 0x4e4f534a),
    json,
    chunk(length, 0x004e4942),
    ...parts,
  ]);
  await writeFile(`${OUT}/${id}.glb`, glb);
  console.log(`${id}: ${(glb.length / 1e6).toFixed(1)} MB`);
}

await mkdir(OUT, { recursive: true });
for (const id of ROCKS) {
  try {
    await pack(id);
  } catch (error) {
    console.log(`::warning::${id} was not fetched (${error.message}); a simpler rock stands in.`);
  }
}
