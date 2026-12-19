import assert from "node:assert/strict";
import {plan,districts} from "../services/logistics/allocation/plan.ts";
export function randomTests(seed){
  let state=seed;
  const pick=n=>Math.floor(((state=(Math.imul(state,1664525)+1013904223)>>>0)/4294967296)*n);
  function shuffle(xs){
    const out=xs.slice();
    for(let i=out.length-1;i>0;i--){const j=pick(i+1);[out[i],out[j]]=[out[j],out[i]]}
    return out;
  }
  const seatId=s=>[s.centre,s.shift,s.number].join("/");
  for(let trial=0;trial<100;trial++){
    const seats=Array.from({length:36},(_,i)=>({centre:"C"+Math.floor(i/12),district:districts[Math.floor(i/12)],
      shift:1+Math.floor(i/4)%3,number:1+i%4,ground:i%4<2,scribe:i%4===0}));
    const people=[];
    for(let step=0;step<40;step++){
      const action=pick(6), id=String(step);
      if(!people.length||action<3){
        const scribe=pick(6)===0;
        people.push({application:"A"+id,candidate:"P"+id,time:String(pick(5)),districts:shuffle(districts),ground:scribe||pick(4)===0,scribe});
      }else if(action===3) people.splice(pick(people.length),1);
      else if(action===4) people[pick(people.length)].districts=shuffle(districts);
      else assert.throws(()=>plan([...people,people[0]],seats),/Repeated candidate/);
      try{
        if(people.length>36||people.filter(p=>p.scribe).length>9||people.filter(p=>p.ground).length>18){
          assert.throws(()=>plan(people,seats),/Insufficient/);continue;
        }
        const rows=plan(people,seats);
        assert.deepEqual(rows,plan(shuffle(people),shuffle(seats)));
        assert.equal(new Set(rows.map(r=>seatId(r.seat))).size,people.length);
        assert.deepEqual(rows.map(r=>r.candidate).sort(),people.map(p=>p.candidate).sort());
        for(const r of rows){
          assert.ok(seats.includes(r.seat));
          assert.equal(r.districts[r.rank-1],r.seat.district);
          assert.ok((!r.ground||r.seat.ground)&&(!r.scribe||r.seat.scribe));
        }
      }catch(e){console.error({seed,trial,step});throw e}
    }
  }
  console.log("PASS 100 seeded sequences x 40 allocation actions. Seed",seed);
}
