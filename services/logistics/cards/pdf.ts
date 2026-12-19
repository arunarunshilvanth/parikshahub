import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { read } from "./storage.js";

export type Card = {
  token:string; exam:string; candidate:string; name:string; photo:string|null;
  centre:string; district:string; shift:number; number:number; verification_base:string;
};
export const objectKey = (c:Pick<Card,"exam"|"token">) => "tickets/"+encodeURIComponent(c.exam)+"/"+c.token+".pdf";
export const verifyUrl = (c:Card) => c.verification_base+"/verify/"+c.token;

export async function render(c:Card) {
  const doc=await PDFDocument.create();
  const page=doc.addPage([595,842]);
  const regular=await doc.embedFont(StandardFonts.Helvetica);
  const bold=await doc.embedFont(StandardFonts.HelveticaBold);
  const navy=rgb(.06,.14,.24), teal=rgb(.01,.42,.39), muted=rgb(.32,.39,.46);
  const white=rgb(1,1,1), pale=rgb(.92,.96,.96);
  function box(x:number,y:number,width:number,height:number,color=pale) {
    page.drawRectangle({x,y,width,height,color});
  }
  function text(label:string,x:number,y:number,size=12,color=navy,strong=false,max=505) {
    const font=strong ? bold : regular;
    size=Math.min(size,size*max/Math.max(1,font.widthOfTextAtSize(label,size)));
    page.drawText(label,{x,y,size,font,color});
  }
  box(0,728,595,114,navy);
  box(0,722,595,6,teal);
  text("PARIKSHAHUB",42,800,12,white,true);
  text("Examination admit card",42,753,29,white,true);
  text(c.exam,405,799,11,white,true,145);
  text(c.photo ? "LOCAL DEMONSTRATION" : "SAMPLE  /  PHOTO REQUIRED",42,688,10,teal,true);
  text(c.name,42,636,25,navy,true,340);
  text("CANDIDATE ID",42,592,10,muted,true);
  text(c.candidate,42,569,12,navy,false,345);
  box(435,547,118,142);
  if (c.photo) {
    const data=await read(c.photo);
    const img=data[0]===137 ? await doc.embedPng(data) : await doc.embedJpg(data);
    const {width,height}=img.scaleToFit(114,138);
    page.drawImage(img,{x:494-width/2,y:618-height/2,width,height});
  } else text("NO PHOTO",463,615,11,muted,true);
  box(42,405,511,109);
  for (const [label,value,x] of [
    ["DISTRICT",c.district,56],["CENTRE",c.centre,230],
    ["SHIFT",String(c.shift),350],["SEAT",String(c.number),464]
  ] as const) {
    text(label,x,477,10,teal,true);
    text(value,x,438,20,navy,true,x===56?160:74);
  }
  const qr=await doc.embedPng(await QRCode.toBuffer(verifyUrl(c),{width:512,margin:4}));
  page.drawImage(qr,{x:35,y:209,width:168,height:168});
  text("Verify this card",226,330,19,navy,true);
  text("Scan the QR code to check the current status.",226,300,12);
  text("The verifier returns a status only.",226,278,12);
  text("A printed copy may be out of date.",226,256,12);
  box(42,193,511,1);
  text("BEFORE YOU TRAVEL",42,159,10,teal,true);
  text("Check the official notice for your reporting time and centre address.",42,129);
  text("Bring your admit card and the required photo identification.",42,107);
  text("PRACTICE SYSTEM    /    NOT VALID FOR ENTRY",42,45,10,muted,true);
  return doc.save();
}
