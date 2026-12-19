import {PNG} from "pngjs";
// Simulated scanner format: 3 columns of 50 rows, four fixed bubbles per row.
const width=360, height=820;
const alphabet="ABCD";
function point(q:number,opt:number) {
  return [26+120*Math.floor(q/50)+opt*22,18+16*(q%50)] as const;
}
export function generate(n:number) {
  const png=new PNG({width,height});
  png.data.fill(255);
  const answers=Array.from({length:150},(_,q)=> (n+q)%13===0?"_":alphabet[(n*3+q*7)%4]!).join("");
  for(let q=0;q<150;q++) for(let o=0;o<4;o++) {
    const [x,y]=point(q,o);
    for(let dy=-6;dy<=6;dy++) for(let dx=-6;dx<=6;dx++) {
      const d=dx*dx+dy*dy;
      if(d>36 || (d<25 && answers[q]!==alphabet[o])) continue;
      const offset=((y+dy)*width+x+dx)*4;
      png.data.fill(25,offset,offset+3);
    }
  }
  return {bytes:PNG.sync.write(png),answers};
}
export function decode(bytes:Buffer) {
  if(bytes.length<24 || bytes.readUInt32BE(16)!==width || bytes.readUInt32BE(20)!==height)
    throw Error("Unsupported sheet layout");
  const png=PNG.sync.read(bytes,{checkCRC:true});
  let result="";
  for(let q=0;q<150;q++) {
    let mark="_";
    for(let o=0;o<4;o++) {
      const [x,y]=point(q,o);
      if(png.data[(y*width+x+6)*4]!>125) throw Error("Missing bubble outline");
      if(png.data[(y*width+x)*4]!>125) continue;
      if(mark!=="_") throw Error("Ambiguous marks");
      mark=alphabet[o]!;
    }
    result+=mark;
  }
  return result;
}
