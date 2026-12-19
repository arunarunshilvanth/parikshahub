import {batch} from "./hub.js";
const exam=process.argv[2]!;
if(!exam.startsWith("PH07-")) throw Error("Test exam required");
batch(exam,"A",true).catch(e=>{console.error(e);process.exitCode=1;});
