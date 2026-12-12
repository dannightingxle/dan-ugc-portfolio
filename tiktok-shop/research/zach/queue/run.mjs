// SHOP_ACCOUNT=deals-with-dan node run.mjs <n|all> [--go]
import {readFileSync,writeFileSync} from "node:fs";
import {postSet} from "./post-mp4.mjs";
import {products} from "/Users/dan/dansdailydeals/tiktok-shop/lib/store.mjs";
const f=new URL("./queue.json",import.meta.url);const q=JSON.parse(readFileSync(f));
const go=process.argv.includes("--go"),n=process.argv[2];
for(const [i,x] of q.entries()){ if(n!=="all"&&+n!==i+1)continue; if(x.done){console.log(i+1,"already scheduled");continue;}
 console.log(`\n(${i+1}) ${x.set.id} ${x.time}`);
 const ok=await postSet(products().find(p=>p.id===x.product),x.set,{schedule:x.time,go});
 if(ok){x.done=new Date().toISOString();writeFileSync(f,JSON.stringify(q,null,1));}
 if(n==="all")await new Promise(r=>setTimeout(r,45000+Math.random()*30000));
}
process.exit(0);
