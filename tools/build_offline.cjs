'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const root=path.resolve(__dirname,'..');
const filename='retro-platform-factory-offline.html';
function checksum(buffer){
 return crypto.createHash('sha256').update(buffer).digest('hex');
}
function writeManifest(dir){
 const digest=checksum(fs.readFileSync(path.join(dir,filename)));
 fs.writeFileSync(path.join(dir,filename+'.sha256'),digest+'  '+filename+'\n','utf8');
}
function verifyManifest(dir){
 const manifest=fs.readFileSync(path.join(dir,filename+'.sha256'),'utf8');
 const match=/^([a-f0-9]{64})  retro-platform-factory-offline\.html\n$/.exec(manifest);
 if(!match||match[0]!==manifest)throw Error('Invalid offline SHA-256 manifest');
 const bytes=fs.readFileSync(path.join(dir,filename));
 if(!bytes.length||checksum(bytes)!==match[1])throw Error('Offline HTML checksum mismatch');
 return match[1];
}
function build(){
 const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
 const generator=fs.readFileSync(path.join(root,'generator.js'),'utf8');
 const tag=/<script\s+src=["']generator\.js["']\s*><\/script>/g;
 if((html.match(tag)||[]).length!==1)throw Error('Expected exactly one local generator.js script tag');
 if(/<\/script/i.test(generator))throw Error('generator.js contains closing script token; cannot embed safely');
 const bundled=html.replace(tag,()=>'<script>\n'+generator+'\n</script>');
 if(/<script[^>]+src=/.test(bundled))throw Error('Offline HTML still depends on external script');
 const dir=path.join(root,'dist');
 fs.mkdirSync(dir,{recursive:true});
 const output=path.join(dir,filename);
 fs.writeFileSync(output,bundled);
 writeManifest(dir);
 verifyManifest(dir);
 console.log('Created '+output+' ('+Buffer.byteLength(bundled)+' bytes), SHA-256 verified');
}
module.exports={build,verifyManifest,writeManifest,filename};
if(require.main===module){
 if(process.argv.length===3&&process.argv[2]==='--verify'){
  console.log('PASS: offline SHA-256 '+verifyManifest(path.join(root,'dist')));
 }else if(process.argv.length===2)build();
 else throw Error('Usage: node tools/build_offline.cjs [--verify]');
}

