// Builds shapes away from the page, so the sliders stay smooth.
import{build}from'./forge.js';
onmessage=e=>{const{id,g,o}=e.data;try{const r=build(g,o),t=['pos','nor','idx','A','C','SI','SW'];r.pos=Float32Array.from(r.pos);r.nor=Float32Array.from(r.nor);r.idx=Uint32Array.from(r.idx);r.A=Float32Array.from(r.A);r.C=Float32Array.from(r.C);r.SI=Uint16Array.from(r.SI);r.SW=Float32Array.from(r.SW);postMessage({id,r},t.map(k=>r[k].buffer))}catch(x){postMessage({id,err:String(x)})}};
postMessage({ready:1});
