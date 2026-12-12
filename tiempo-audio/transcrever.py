"""Transcrição local, sem fallback remoto. Use uma pasta de modelo previamente baixada."""
import sys, json
from pathlib import Path
from faster_whisper import WhisperModel
folder=Path(sys.argv[1]).resolve()
if not (folder/'model.bin').is_file():
    raise SystemExit("Configure TIEMPO_WHISPER_DIR com um modelo local do faster-whisper.")
m=WhisperModel(str(folder), device='cpu', compute_type='int8', local_files_only=True)
segments,info=m.transcribe(sys.argv[2],language='pt',beam_size=4,vad_filter=True,condition_on_previous_text=False)
if info.duration>600: raise SystemExit('Áudio longo demais. O piloto aceita até 10 minutos.')
out=[]
for s in segments:
    if s.end>600: raise SystemExit("Áudio longo demais. O piloto aceita até 10 minutos.")
    if s.text.strip():out.append({"inicio":round(s.start,2),"fim":round(s.end,2),"texto":s.text.strip()})
print(json.dumps({"transcricao":" ".join(s["texto"] for s in out),"segmentos":out},ensure_ascii=False))
