# The voice that leads a driver (src/weat/voice.ts): makes public/assets/voice/navigation.mp3, all of its phrases one
# after another, and src/weat/voice.json, where each lies in it.
#
#   <python with qwen-tts and transformers, on a GPU> scripts/weat_navigation_voice.py <folder to keep takes in>
#
# Spoken by Qwen3-TTS-12Hz-1.7B-CustomVoice (Alibaba's Qwen team, Apache 2.0:
# https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice), its voice "Serena". Of some takes of each phrase the one
# is kept that Whisper (OpenAI, Apache 2.0) hears right and that is spoken as high and as fast as the others. The takes are kept, so a
# street that is new in roads.json (scripts/weat_roads.py) is all that is made the next time.

import json
import pathlib
import re
import subprocess
import sys

import numpy as np
import soundfile
import torch

ROOT = pathlib.Path(__file__).resolve().parent.parent
KEPT = pathlib.Path(sys.argv[1])
VOICE = 'Qwen/Qwen3-TTS-12Hz-1.7B-CustomVoice'
EAR = 'openai/whisper-large-v3-turbo'
SPEAKER = 'Serena'
MANNER = '车载导航语音播报。语气平稳、清晰、亲切，语速适中。'
TAKES = 10
# As high as it usually speaks (Hz): of takes as good as one another, the nearest to it and to the usual pace.
PITCH = 240
# Between two phrases in the file, and left before and after each (s).
APART_S = 0.25
EDGE_S = 0.03
RATE = 24000
# (A take now and then does not end: cut off here, it is not the one kept.)
LONGEST_S = 8

PHRASES = {
    'planning': '正在规划路线。',
    'start': '开始导航。',
    'ahead300': '前方三百米，',
    'ahead200': '前方两百米，',
    'ahead100': '前方一百米，',
    'then': '然后，',
    'there': '已到达目的地。',
    'turn-left': '左转。',
    'turn-right': '右转。',
    'turn-keepLeft': '靠左行驶。',
    'turn-keepRight': '靠右行驶。',
    'turn-back': '请掉头。',
    'turn-straight': '直行。',
    'turn-arrive': '到达目的地。',
    'turn-walk': '车辆无法继续前行，请步行前往目的地。',
}


# Names that are read right only as they sound.
SOUNDS = {'Rickabaugh Way': 'Rickabaw Way', 'West Brokaw Road': 'West Broh-kaw Road', 'Chastain Place': 'Chass-tain Place', 'Duane Avenue': 'Dwayne Avenue', 'Reed Street': 'Reid Street', 'Notre Dame Avenue': 'Noter Dame Avenue'}
ORDINALS = {'1st': 'First', '2nd': 'Second', '3rd': 'Third', '4th': 'Fourth', '5th': 'Fifth', '6th': 'Sixth', '7th': 'Seventh'}


def sound(street):
    """A street's name as it is to be spoken."""
    return SOUNDS.get(street) or ' '.join(ORDINALS.get(w, w) for w in street.split())


def said(text):
    """What is said, without what is only written: marks, case, a street's kind in short."""
    text = text.lower()
    for a, b in {'300': '三百', '200': '两百', '100': '一百', '二百': '两百', 'ave.': 'avenue', 'st.': 'street', 'rd.': 'road', '調': '掉', '调头': '掉头'}.items():
        text = text.replace(a, b)
    return re.sub(r'[^\w]', '', text)


def off(a, b):
    """How many letters of one are not the other's."""
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]


def pitch(wav):
    """How high it is spoken (Hz)."""
    found = []
    for i in range(0, len(wav) - 960, 240):
        x = wav[i : i + 960] - wav[i : i + 960].mean()
        if np.sqrt(np.mean(x**2)) < 0.03:
            continue
        like = np.correlate(x, x, 'full')[959:]
        k = RATE // 400 + int(np.argmax(like[RATE // 400 : RATE // 120]))
        if like[k] > 0.5 * like[0]:
            found.append(RATE / k)
    return float(np.median(found)) if found else 0.0


def trimmed(wav):
    """Without the silence round it, and as loud as the others."""
    n = RATE // 100
    loud = np.array([np.sqrt(np.mean(wav[i : i + n] ** 2)) for i in range(0, len(wav) - n, n)])
    on = np.flatnonzero(loud > loud.max() * 0.03)
    edge = int(EDGE_S * RATE)
    wav = wav[max(0, on[0] * n - edge) : (on[-1] + 1) * n + edge].copy()
    wav *= 0.09 / np.sqrt(np.mean(wav[np.abs(wav) > 0.01] ** 2))
    wav = np.tanh(wav * 1.1) / 1.1
    k = np.linspace(0, 1, edge)
    wav[:edge] *= k
    wav[-edge:] *= k[::-1]
    return wav


def main():
    KEPT.mkdir(parents=True, exist_ok=True)
    streets = sorted({r['name'] for r in json.loads((ROOT / 'src/weat/roads.json').read_text()) if r.get('name')})
    phrases = PHRASES | {f'onto {s}': f'进入 {sound(s)}。' for s in streets}
    file = lambda key: KEPT / f'{re.sub("[^A-Za-z0-9-]+", "_", key)}.wav'
    new = {k: t for k, t in phrases.items() if not file(k).exists()}
    if new:
        from qwen_tts import Qwen3TTSModel
        from transformers import pipeline

        model = Qwen3TTSModel.from_pretrained(VOICE, device_map='cuda:0', dtype=torch.bfloat16)
        ear = pipeline('automatic-speech-recognition', model=EAR, device='cuda:0', dtype=torch.float16)
        for key, text in new.items():
            torch.manual_seed(7)
            wavs, rate = model.generate_custom_voice(text=[text] * TAKES, language=['Chinese'] * TAKES, speaker=[SPEAKER] * TAKES, instruct=[MANNER] * TAKES)
            assert rate == RATE, rate
            wavs = [trimmed(np.asarray(w, dtype=np.float32)[: LONGEST_S * RATE]) for w in wavs]
            heard = [ear({'raw': np.pad(w, RATE // 2), 'sampling_rate': RATE}, generate_kwargs={'language': 'zh'})['text'] for w in wavs]
            length = [len(w) / RATE for w in wavs]
            usual = float(np.median(length))
            high = [pitch(w) for w in wavs]
            name = key.removeprefix('onto ')
            wrong = [min(off(said(h), said(text)), off(said(h), said(f'进入{name}'))) for h in heard]
            best = min(range(TAKES), key=lambda i: (wrong[i], abs(high[i] / PITCH - 1) + abs(length[i] / usual - 1)))
            print(f'{key}: {wrong[best]} off, {high[best]:.0f} Hz, {length[best]:.2f} s (of {min(length):.2f} to {max(length):.2f}) | {heard[best]} | {heard}', flush=True)
            soundfile.write(file(key), wavs[best], RATE)
    parts, cuts, at = [], {}, APART_S
    parts.append(np.zeros(int(APART_S * RATE), dtype=np.float32))
    for key in phrases:
        wav, _ = soundfile.read(file(key), dtype='float32')
        cuts[key] = [round(at, 3), round(len(wav) / RATE, 3)]
        parts += [wav, np.zeros(int(APART_S * RATE), dtype=np.float32)]
        at += len(wav) / RATE + int(APART_S * RATE) / RATE
    whole = KEPT / 'all.wav'
    soundfile.write(whole, np.concatenate(parts), RATE)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', whole, '-ac', '1', '-b:a', '64k', ROOT / 'public/assets/voice/navigation.mp3'], check=True)
    (ROOT / 'src/weat/voice.json').write_text(json.dumps(cuts, ensure_ascii=False, indent=1) + '\n')
    print(f'{len(cuts)} phrases, {at:.0f} s')


main()
