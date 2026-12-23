// bakes everything the Unity project needs: node all.cjs [people] [beasts] [kit] [moves]
const fs=require('fs'),O=process.env.EDEN_REPO+'/unity/Eden3D/Assets/Eden/Resources/Eden/';const want=process.argv.slice(2);
const P=[['player',{id:42,sex:'m',kin:3},{hat:'none',beard:'none',body:'man_a',front:'swept',back:'shaggy',tall:1,broad:1,pal:[0,'#e9e2d2','#3f6fb0','#5a3a24',0,'#f4ecdc','#2a1c12','#d8b060']}]];
for(const[i,s]of[[11,'m'],[24,'m'],[37,'m'],[53,'m'],[68,'m'],[12,'f'],[25,'f'],[38,'f'],[54,'f'],[69,'f']])P.push([(s=='m'?'man':'woman')+i,{id:i,sex:s}]);
P.push(['guard71',{id:71,sex:'m',job:'guard'}],['guard72',{id:85,sex:'m',job:'guard'}],['priest81',{id:81,sex:'m',job:'priest'}],['farmer91',{id:93,sex:'m',job:'farmer'}],['boy31',{id:31,sex:'m',age:'child'}],['girl32',{id:33,sex:'f',age:'child'}],['elder41',{id:41,sex:'m',age:'elder'}],['elder43',{id:44,sex:'f',age:'elder'}],['elf61',{id:61,sex:'f',folk:'elf'}],['dwarf62',{id:62,sex:'m',folk:'dwarf'}],['halfling63',{id:63,sex:'f',folk:'halfling'}]);
const C=[['horse','horse',{}],['wolf','wolf',{coarse:1}],['bear','bear',{coarse:1}],['boar','boar',{coarse:1}],['spider','spider',{coarse:1}]];
(async()=>{const[b,p]=await require('./run.cjs').open();const put=(n,d)=>fs.writeFileSync(O+'Models/'+n+'.bytes',Buffer.from(d,'base64'));
if(want.includes('people'))for(const[n,s,o]of P){const r=await p.evaluate(([n,s,o])=>person(n,s,o),[n,s,o||{}]);put('person_'+n,r.d);console.log(n,(r.d.length*.75/1e6).toFixed(2),JSON.stringify(r.info))}
if(want.includes('moves'))for(const n of['man_a','man_b','woman_a','woman_b','child','elder','guard']){const r=await p.evaluate(n=>moves(n),n);put('moves_'+n,r.d);console.log(n,(r.d.length*.75/1e6).toFixed(2),JSON.stringify(r.info[0]))}
if(want.includes('beasts'))for(const[n,k,o]of C){const r=await p.evaluate(([n,k,o])=>creature(n,k,o),[n,k,o]);put('beast_'+n,r.d);console.log(n,(r.d.length*.75/1e6).toFixed(2),JSON.stringify(r.info))}
if(want.includes('kit')){const r=await p.evaluate(()=>kit());put('kit',r.d);for(const k in r.pics)fs.writeFileSync(O+'Textures/'+k+'.'+r.pics[k][1],Buffer.from(r.pics[k][0],'base64'));for(const t of fs.readdirSync('../page/tex'))fs.copyFileSync('../page/tex/'+t,O+'Textures/ground_'+t);console.log('kit',(r.d.length*.75/1e6).toFixed(2))}
await b.close()})()
