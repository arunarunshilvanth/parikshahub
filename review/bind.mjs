// Adjust explicit loopback listeners only inside the image. Compose publishes only web and QR.
import {readFileSync,writeFileSync} from "node:fs";
for(const file of ["portal/server.mjs",...["applications","logistics","results","gateway"].map(s=>"services/"+s+"/src/server.ts")]){
  const source=readFileSync(file,"utf8");
  const fixed=source.replace(/(\.listen\(\s*[^,\n]+,\s*)["'](?:127\.0\.0\.1|localhost)["']/g,'$1"0.0.0.0"');
  writeFileSync(file,file==="portal/server.mjs"?fixed.replace("Portal http://127.0.0.1:5173","Portal on the published Compose web port"):fixed);
}
