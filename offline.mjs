// Bundle the static Vite build for opening directly from a local drive.
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
const read = (p) => readFileSync("dist/" + p, "utf8");
let html = read("index.html");
let files = {};
for (const name of readdirSync("public")) {
  let type = {
    txt: "text/plain",
    json: "application/json",
    png: "image/png",
    jpg: "image/jpeg",
    webp: "image/webp",
    bin: "application/octet-stream",
  }[name.split(".").pop()];
  files["/" + name] =
    "data:" +
    type +
    ";base64," +
    readFileSync("dist/" + name).toString("base64");
}
let js = read(html.match(/src="\/(assets\/[^"]+.js)"/)[1]),
  css = read(html.match(/href="\/(assets\/[^"]+.css)"/)[1]);
html = html
  .replace(/<script type="module"[^>]+><\/script>/, "")
  .replace(/<link rel="stylesheet"[^>]+>/, () => "<style>" + css + "</style>");
let prelude =
  "const assets=" +
  JSON.stringify(files) +
  ';const nativeFetch=window.fetch.bind(window);window.fetch=(url,options)=>nativeFetch(assets[url]||url,options);const imageSrc=Object.getOwnPropertyDescriptor(HTMLImageElement.prototype,"src");Object.defineProperty(HTMLImageElement.prototype,"src",{...imageSrc,set(url){imageSrc.set.call(this,assets[url]||url)}});';
js = js
  .replaceAll("/audit.json", files["/audit.json"])
  .replaceAll("</script", "<\\/script");
writeFileSync(
  process.argv[2] || "SkiSim.html",
  html.replace(
    "</body>",
    () => '<script type="module">' + prelude + js + "</script></body>",
  ),
);
