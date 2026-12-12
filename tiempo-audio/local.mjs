import {fileURLToPath} from 'node:url';
import {createServer} from 'node:http';
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {sample,verify,extrairLocal} from './motor.mjs';
const root=new URL('./',import.meta.url), run=promisify(execFile);
const port=Number(process.env.TIEMPO_PORT||4174);
const origin='http://127.0.0.1:'+port;
const file=(name)=>readFile(new URL(name,root));
const safeHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; media-src blob:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"};
function send(res,status,data,type='application/json; charset=utf-8'){res.writeHead(status,{...safeHeaders,'Content-Type':type});res.end(type.startsWith('application/json')?JSON.stringify(data):data)}
async function read(req,limit){const b=[];let size=0;for await(const c of req){size+=c.length;if(size>limit)throw Error('Arquivo acima do limite do piloto.');b.push(c)}return Buffer.concat(b)}
const active=new Set();
const mime=new Map([['audio/wav','wav'],['audio/x-wav','wav'],['audio/webm','webm'],['video/webm','webm'],['audio/ogg','ogg'],['audio/opus','ogg'],['audio/mpeg','mp3'],['audio/mp4','m4a'],['audio/x-m4a','m4a']]);
export const server=createServer(async(req,res)=>{
 const host=req.headers.host;if(host!=='127.0.0.1:'+port)return send(res,403,{erro:'Abra o endereço local indicado pelo servidor.'});
 try{
  const p=new URL(req.url,origin).pathname;
  if(req.method==='GET'){
   if(p==='/')return send(res,200,await file('index.html'),'text/html; charset=utf-8');
   if(p==='/app.js')return send(res,200,await file('app.js'),'text/javascript; charset=utf-8');
   if(p==='/style.css')return send(res,200,await file('style.css'),'text/css; charset=utf-8');
   if(p==='/status')return send(res,200,{audioConfigurado:!!process.env.TIEMPO_WHISPER_DIR});
   if(p==='/exemplo')return send(res,200,{contexto:sample.context,transcricao:sample.text,resultado:verify(sample.expected,sample.text,sample.context)});
  }
  if(req.method==='POST'){
   if(req.headers.origin!==origin)return send(res,403,{erro:'Origem não autorizada.'});
   if(p==='/transcrever'){
    if(active.has(p))return send(res,429,{erro:'Já há uma transcrição em processamento.'});
    const extension=mime.get(String(req.headers['content-type']||'').split(';')[0]);
    if(!extension)return send(res,415,{erro:'Formato não aceito. Use WAV, MP3, M4A, OGG ou WebM.'});
    if(!process.env.TIEMPO_WHISPER_DIR)return send(res,503,{erro:'Transcrição local não configurada. Use o exemplo ou informe uma transcrição.'});
    active.add(p);let dir=null;
    try{
     const bytes=await read(req,15*1024*1024);if(!bytes.length)throw Error('Áudio vazio.');
     dir=await mkdtemp(join(tmpdir(),'tiempo-'));const path=join(dir,'entrada.'+extension);await writeFile(path,bytes,{mode:0o600});
     const {stdout}=await run(process.env.TIEMPO_PYTHON||'python', [fileURLToPath(new URL('transcrever.py',root)),process.env.TIEMPO_WHISPER_DIR,path],{timeout:240000,maxBuffer:2*1024*1024,windowsHide:true,env:{...process.env,PYTHONIOENCODING:'utf-8',HF_HUB_OFFLINE:'1'}});
     return send(res,200,JSON.parse(stdout));
    }catch{return send(res,422,{erro:'Não foi possível transcrever localmente. Confira o formato, o limite de 10 min e o modelo instalado.'});}
    finally{active.delete(p);if(dir)await rm(dir,{recursive:true,force:true});}
   }
   if(p==='/interpretar'){
    if(active.has(p))return send(res,429,{erro:'Já há uma interpretação em processamento.'});
    active.add(p);
    try{const {transcricao,contexto}=JSON.parse(await read(req,65000));if(typeof transcricao!=='string'||transcricao.length>30000||transcricao.trim().length<5)throw Error('Informe uma transcrição de até 30 mil caracteres.');return send(res,200,await extrairLocal(transcricao,contexto));}
    catch{return send(res,422,{erro:'Não consegui completar a interpretação. Confira a transcrição e se o modelo local do Ollama está ativo.'});}
    finally{active.delete(p);}
   }
  }
  return send(res,404,{erro:'Rota não encontrada.'});
 }catch{return send(res,400,{erro:'Não foi possível ler o arquivo ou a solicitação.'});}
});
if(!process.env.TIEMPO_NO_LISTEN)server.listen(port,'127.0.0.1',()=>console.log('Tiempo áudio em '+origin));
