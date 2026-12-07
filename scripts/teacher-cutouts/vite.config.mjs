import { fileURLToPath } from "node:url";
export default {
  root: fileURLToPath(new URL(".", import.meta.url)),
  resolve: { alias: { "@": fileURLToPath(new URL("../../src", import.meta.url)) } },
  build: { outDir: "/tmp/cutout-build", emptyOutDir: true, rollupOptions: { input: { index: fileURLToPath(new URL("./index.html", import.meta.url)), animals: fileURLToPath(new URL("./animals.html", import.meta.url)), view: fileURLToPath(new URL("./view.html", import.meta.url)) } } },
  logLevel: "warn",
};
