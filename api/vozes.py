"""AS VOZES DAS ATIVIDADES DO CONVERSATION MAKER (Pedro, 28/11/2026: "gerar mp3 ao publicar")

Ao clicar em "💾 Salvar no portal", o navegador manda aqui as frases que têm 🔊 na atividade (as palavras do
Important Words, os botões data-ouvir e a frase do "ouça e escolha", as mesmas regras do fisk-hub
scripts/series-vozes-textos.js). Esta função gera cada mp3 com o edge-tts e devolve em base64; o app.js grava os mp3
DENTRO do .cmjson da atividade (campo `vozes`), e o Hub toca de lá. Nada de chave da Azure.

POST (JSON) { profToken, semente, lingua: 'en' | 'es', textos: [...] }
    → { ok, voz, a: { "<texto>": "<mp3 em base64>" }, falharam: [...] }

⚠️ REGRAS DA VOZ (CLAUDE.md do portal-aluno-fisk, "Voz"): sempre TTS neural, nunca a do navegador. Inglês americano
padrão, espanhol mexicano (o do Inmediato): o sotaque é cenário, não matéria. Uma voz por atividade (a semente),
homem ou mulher, e nunca muda dentro dela. As listas são as mesmas do portal (api/voz.js) e do series-vozes.py do Hub.

Por que Python: o edge-tts assina cada conexão com um token que a Microsoft muda de tempos em tempos, e o pacote
oficial acompanha. Uma cópia em JavaScript quebraria calada na próxima mudança.
"""
import asyncio
import base64
import hashlib
import json
import re
import urllib.request
from http.server import BaseHTTPRequestHandler

import edge_tts

FISK_HUB_API = ('https://script.google.com/macros/s/AKfycbw13tpIVD3Ji9XhWW1VwDSw8qAZOmtMGPV0FI1rlHpEQ7HABumVpi_aMWQXfo7dwkd1'
                '/exec')   # a mesma do fisk-auth.js
VOZES = {
    'en': ['en-US-AvaNeural', 'en-US-AndrewNeural', 'en-US-EmmaNeural', 'en-US-BrianNeural', 'en-US-JennyNeural',
           'en-US-GuyNeural', 'en-US-MichelleNeural', 'en-US-ChristopherNeural', 'en-US-AriaNeural', 'en-US-EricNeural'],
    'es': ['es-MX-DaliaNeural', 'es-MX-JorgeNeural'],
}
TAXA = '-8%'          # o mesmo ritmo do api/voz.js e do series-vozes.py
MAX_TEXTOS = 80       # uma atividade tem 20 a 40; o .cmjson tem teto de 2 MB no backend (CmPortal.js)
MAX_TEXTO = 300


def voz_de(lingua, semente):
    lista = VOZES.get(lingua) or VOZES['en']
    return lista[hashlib.sha256(str(semente or '').encode('utf-8')).digest()[0] % len(lista)]


def falado(texto):
    # as setas da entonação ("isn't it? ↓") e as barras são para o olho; a voz leria "down arrow"
    return re.sub(r'\s+', ' ', re.sub(r'[↑↓→←↗↘⬆⬇/]+', ' ', texto)).strip() or texto


def prof_valido(token):
    """profCheck no backend do Hub, como o fisk-auth.js. Falha fechada."""
    if not token:
        return False
    try:
        req = urllib.request.Request(FISK_HUB_API, data=json.dumps({'action': 'profCheck', 'token': str(token)}).encode('utf-8'),
                                     headers={'Content-Type': 'text/plain;charset=utf-8'})
        with urllib.request.urlopen(req, timeout=20) as r:
            j = json.loads(r.read().decode('utf-8'))
        return bool(j and j.get('ok') and j.get('prof'))
    except Exception:  # noqa: BLE001
        return False


async def um(sem, voz, texto):
    async with sem:
        for tentativa in range(3):
            try:
                partes = []
                async for c in edge_tts.Communicate(falado(texto), voz, rate=TAXA).stream():
                    if c['type'] == 'audio':
                        partes.append(c['data'])
                mp3 = b''.join(partes)
                if len(mp3) < 1000:
                    raise RuntimeError('mp3 vazio')
                return texto, base64.b64encode(mp3).decode('ascii')
            except Exception:  # noqa: BLE001
                await asyncio.sleep(1 + tentativa)
        return texto, None


async def gera(voz, textos):
    sem = asyncio.Semaphore(6)
    return await asyncio.gather(*[um(sem, voz, t) for t in textos])


def limpa_textos(lista):
    vistos, out = set(), []
    for t in lista if isinstance(lista, list) else []:
        t = str(t or '').strip()[:MAX_TEXTO]
        if t and t not in vistos:
            vistos.add(t)
            out.append(t)
    return out[:MAX_TEXTOS]


class handler(BaseHTTPRequestHandler):
    def _responde(self, status, corpo):
        dados = json.dumps(corpo, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(dados)))
        self.end_headers()
        self.wfile.write(dados)

    def do_POST(self):
        try:
            n = int(self.headers.get('Content-Length') or 0)
            req = json.loads(self.rfile.read(min(n, 200000)).decode('utf-8') or '{}')
        except Exception:  # noqa: BLE001
            return self._responde(400, {'ok': False, 'error': 'Pedido ilegível.'})
        if not prof_valido(req.get('profToken')):
            return self._responde(401, {'ok': False, 'error': 'Sessão expirada. Entre novamente.'})
        textos = limpa_textos(req.get('textos'))
        lingua = 'es' if req.get('lingua') == 'es' else 'en'
        voz = voz_de(lingua, req.get('semente'))
        if not textos:
            return self._responde(200, {'ok': True, 'voz': voz, 'a': {}, 'falharam': []})
        res = asyncio.run(gera(voz, textos))
        a = {t: b for t, b in res if b}
        return self._responde(200, {'ok': True, 'voz': voz, 'a': a, 'falharam': [t for t, b in res if not b]})
