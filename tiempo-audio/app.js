const $=id=>document.getElementById(id);
let audio=null, recorder=null, blobUrl=null, output=null, example=false;
const msg=text=>$('status').textContent=text;
const context=()=>Object.fromEntries(['obra','data','solicitante'].map(k=>[k,$(k).value]));
const e=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function req(url,options){const r=await fetch(url,options),x=await r.json();if(!r.ok)throw Error(x.erro||'Solicitação incompleta.');return x}
function changeAudio(x){audio=x;if(blobUrl)URL.revokeObjectURL(blobUrl);blobUrl=URL.createObjectURL(x);$('play').src=blobUrl;$('play').hidden=false;$('transcrever').disabled=false}
$('audio').onchange=()=>{const f=$('audio').files[0];if(f){if(f.size>15*1024*1024){msg('O piloto aceita até 15 MiB.');return}changeAudio(f)}};
$('record').onclick=async()=>{
 if(recorder?.state==='recording'){recorder.stop();return}
 try{
  const stream=await navigator.mediaDevices.getUserMedia({audio:true});const parts=[];
  try{recorder=new MediaRecorder(stream)}catch(err){stream.getTracks().forEach(t=>t.stop());throw err}
  const timer=setTimeout(()=>{if(recorder.state==='recording')recorder.stop()},10*60*1000);
  recorder.ondataavailable=x=>{if(x.data.size)parts.push(x.data)};
  recorder.onstop=()=>{clearTimeout(timer);stream.getTracks().forEach(t=>t.stop());$('record').textContent='Gravar áudio';if(parts.length)changeAudio(new Blob(parts,{type:recorder.mimeType}));msg('Gravação encerrada. Confira antes de transcrever.');};
  recorder.start();$('record').textContent='Parar gravação';msg('Gravando no dispositivo.');
 }catch{msg('Microfone indisponível ou não autorizado. Você pode anexar um arquivo.')}
};
function invalidate(){output=null;$('review').hidden=true}
for(const id of ['obra','data','solicitante','tx'])$(id).addEventListener('input',invalidate);
$('transcrever').onclick=async()=>{if(!audio)return;$('transcrever').disabled=true;msg('Transcrevendo no computador…');
 try{const current=audio;const a=await req('/transcrever',{method:'POST',headers:{'Content-Type':current.type},body:current});if(current!==audio){msg('O áudio mudou. Transcreva o arquivo selecionado.');return}$('tx').value=a.transcricao;invalidate();msg(a.transcricao?'Confira a transcrição e toque em Interpretar.':'Nenhuma fala encontrada.')}catch(err){msg(err.message)}finally{$('transcrever').disabled=false}};
$('exemplo').onclick=async()=>{try{const x=await req('/exemplo');for(const [k,v] of Object.entries(x.contexto))$(k).value=v;$('tx').value=x.transcricao;render(x.resultado,true);msg('Exemplo de teste. Nenhum modelo foi chamado.')}catch(err){msg(err.message)}};
$('interpretar').onclick=async()=>{try{
 const ctx=context();if(!ctx.obra||!ctx.data||!ctx.solicitante){msg('Preencha obra, data e solicitante.');return}
 $('interpretar').disabled=true;msg('Interpretando a transcrição com o modelo local…');invalidate();
 const tx=$('tx').value;const drafted=await req('/interpretar',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({transcricao:tx,contexto:ctx})});if(tx!==$('tx').value||JSON.stringify(ctx)!==JSON.stringify(context())){msg('A transcrição ou a identificação mudou. Interprete de novo.');return}render(drafted,false);msg('Confira cada rascunho e os trechos usados.');
 }catch(err){msg(err.message)}finally{$('interpretar').disabled=false}};
const li=(text,trecho='')=>'<li>'+e(text)+(trecho?'<small class="evidence">Trecho: '+e(trecho)+'</small>':'')+'</li>';
const card=(title,body,alert=false)=>'<article class="doc'+(alert?' alert':'')+'"><h3>'+e(title)+'</h3>'+body+'</article>';
function render(o,demo){
 output=o;example=demo;const list=[];
 if(o.diario){const d=o.diario;list.push(card('Diário de obra · rascunho','<ul>'+[...d.clima.map(v=>li('Clima — '+[v.periodo,v.condicao].filter(Boolean).join(': '),v.trecho)),...d.atividades.map(v=>li(v.estado+': '+v.texto,v.trecho)),...d.ocorrencias.map(v=>li('Ocorrência: '+v.texto,v.trecho))].join('')+'</ul>'))}
 for(const p of o.pedidos)list.push(card(p.tipo==='material'?'Pedido de material · rascunho':'Pedido de locação · rascunho','<ul>'+p.itens.map(v=>li([v.item,v.especificacao,v.quantidade==null?'Quantidade a confirmar':v.quantidade+' '+(v.unidade||'(unidade a confirmar)'),v.necessidade?'Necessidade: '+v.necessidade:null,v.periodo_locacao?'Período: '+v.periodo_locacao:null].filter(Boolean).join(' · '),v.trecho)).join('')+'</ul>'));
 if(o.alertas.length||o.duvidas.length)list.push(card('Pontos para confirmar','<ul>'+[...o.alertas.map(x=>li(x.mensagem)),...o.duvidas.map(x=>li(x.texto,x.trecho))].join('')+'</ul>',true));
 $('result').innerHTML=list.join('')||'<p>Não identifiquei diário ou pedido neste relato.</p>';$('review').hidden=false;$('review').scrollIntoView({block:'start'});
}
$('copy').onclick=()=>{if(!output)return;const url=URL.createObjectURL(new Blob([JSON.stringify({...output,exemplo:example},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='Tiempo-rascunhos-'+(output.contexto.data||'sem-data')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
$('print').onclick=()=>window.print();
req('/status').then(s=>$('audioHelp').textContent=s.audioConfigurado?'Transcrição configurada para rodar localmente.':'Sem modelo de áudio neste computador? Abra o exemplo ou cole a transcrição.').catch(()=>{});
