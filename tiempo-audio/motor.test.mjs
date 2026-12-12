import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verify,sample,extrairLocal} from './motor.mjs';
const good=()=>structuredClone(sample.expected);
test('um relato com os três resultados não confunde recebimento com pedido',()=>{
 const r=verify(good(),sample.text,sample.context);assert.equal(r.diario.clima.length,2);assert.deepEqual(r.diario.atividades.map(x=>x.estado),['realizada','andamento','planejada']);assert.equal(r.diario.ocorrencias.length,1);assert.deepEqual(r.pedidos.map(x=>x.tipo),['material','locacao']);assert.equal(r.pedidos[0].itens[0].quantidade,10);assert.equal(r.pedidos[1].itens[0].quantidade,1);assert.equal(r.pedidos[1].itens[0].especificacao,'400 litros');assert.equal(r.pedidos[1].numero,null)
});
test('sem trecho literal, entrada descartada; frase negativa ou recebimento não vira pedido',()=>{
 const x=good();x.pedidos.push({...x.pedidos[0],item:'Brita',trecho:'Não pede brita.'},{...x.pedidos[0],item:'Cimento',trecho:'Chegaram 20 sacos de cimento.'},{...x.pedidos[0],item:'Areia',trecho:'Solicitamos seis sacos de areia.'});
 const r=verify(x,sample.text,sample.context);assert.equal(r.pedidos.length,2);assert.equal(r.alertas.filter(a=>a.tipo==='intencao').length,2);assert(r.alertas.some(a=>a.tipo==='evidencia'));
});
test('repetição não duplica e campo faltante não é inventado',()=>{
 const x=good();x.pedidos[0].quantidade=null;x.pedidos.push({...x.pedidos[0]});const r=verify(x,sample.text,sample.context);
 assert.equal(r.pedidos[0].itens.length,1);assert.equal(r.pedidos[0].itens[0].quantidade,null);assert(r.alertas.some(a=>a.tipo==='pedido'));assert(r.alertas.some(a=>a.tipo==='data_do_pedido'));
});
test('aviso de contexto inválido e saída sem dados inventados',()=>{const x=good();for(const k of Object.keys(x))x[k]=[];const r=verify(x,'Relato sem pedido.',{data:'2026-02-30'});assert.equal(r.diario,null);assert.equal(r.pedidos.length,0);assert(r.alertas.some(x=>x.tipo==='contexto'))});
test('contrato do adaptador Ollama com resposta controlada',async()=>{const r=await extrairLocal(sample.text,sample.context,async(url,opt)=>{assert.equal(url,'http://127.0.0.1:11434/api/chat');let b=JSON.parse(opt.body);assert.equal(b.format.additionalProperties,false);assert.equal(b.messages[0].role,'system');return {ok:true,json:async()=>({message:{content:JSON.stringify(good())}})}});assert.equal(r.status,'rascunho_para_revisao')});
test('pedido único não cria diário; locações independentes não se agrupam',()=>{
 const a=good();a.clima=[];a.atividades=[];a.ocorrencias=[];a.pedidos=[a.pedidos[1],{...a.pedidos[1],item:'Andaime',quantidade:null,trecho:'Aluga andaime, ainda não sei quantos.'}];
 const r=verify(a,sample.text+' Aluga andaime, ainda não sei quantos.',sample.context);assert.equal(r.diario,null);assert.equal(r.pedidos.length,2);assert.notEqual(r.pedidos[0].itens[0].item,r.pedidos[1].itens[0].item);assert.equal(r.pedidos[1].itens[0].quantidade,null);
});
