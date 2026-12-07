// Puts a Tripo export whose Armature sits at the scene root under a "node_0" node (what repose-to-clips.mjs expects) and drops its animations.
//   node scripts/wrap-node0.mjs <in.glb> <out.glb>
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);
const [i,o]=process.argv.slice(2); const d=await io.read(i);
for (const a of d.getRoot().listAnimations()) a.dispose();
const sc=d.getRoot().listScenes()[0]; const n0=d.createNode("node_0");
for (const c of sc.listChildren()) { sc.removeChild(c); n0.addChild(c); } sc.addChild(n0);
await io.write(o,d);
