"""Build the local preview's 60-second city ambience files from supplied videos.

Run with --ffmpeg PATH --selections PATH_TO_CLIP_TIMESTAMPS_JSON.
Original files and selections are read only. Requires only Python's standard library.
"""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--ffmpeg', type=Path, required=True)
parser.add_argument('--selections', type=Path, required=True)
args = parser.parse_args()
output = Path(__file__).resolve().parents[1] / 'us-fireworks-scroll-three/assets/audio/cities'
output.mkdir(parents=True, exist_ok=True)
source_records = json.loads(args.selections.read_text(encoding='utf-8'))
base_filter = 'highpass=f=80,equalizer=f=1800:t=o:w=1:g=1.5,acompressor=threshold=0.08:ratio=3:attack=3:release=180:makeup=1:knee=4:link=maximum:detection=peak'
target = 'loudnorm=I=-23:TP=-4:LRA=7'
records = []


def run(arguments):
    result = subprocess.run([str(args.ffmpeg), '-hide_banner', '-nostdin', *arguments], capture_output=True)
    if result.returncode:
        raise RuntimeError(result.stderr.decode(errors='replace')[-3000:])
    return result


def measurement(stderr):
    matches = re.findall(r'\{[^{}]*"input_i"[^{}]*\}', stderr.decode(errors='replace'))
    if not matches:
        raise RuntimeError('No loudness measurement returned')
    return json.loads(matches[-1])


for record in source_records:
    city = record['city']
    slug = city.lower().replace(' ', '-')
    source = Path(record['source_video'])
    if not source.exists():
        source = source.parent / 'mp4' / source.name
    if not source.exists():
        raise FileNotFoundError(source)
    destination = output / f'{slug}.mp3'
    if destination.exists():
        raise FileExistsError(f'Refusing to overwrite {destination}')
    inputs = ['-ss', str(record['source_start_seconds']), '-i', str(source), '-t', '60', '-map', '0:a:0', '-vn']
    analysis = measurement(run([*inputs, '-af', base_filter + ',' + target + ':print_format=json', '-f', 'null', '-']).stderr)
    normalization = target + f":measured_I={analysis['input_i']}:measured_TP={analysis['input_tp']}:measured_LRA={analysis['input_lra']}:measured_thresh={analysis['input_thresh']}:offset={analysis['target_offset']}:linear=true"
    processing = base_filter + ',' + normalization + ',afade=t=in:st=0:d=0.75,afade=t=out:st=58.5:d=1.5'
    run(['-loglevel', 'error', '-n', *inputs, '-af', processing,
         '-ar', '44100', '-ac', '2', '-c:a', 'libmp3lame', '-q:a', '2',
         '-map_metadata', '-1', '-metadata', f'title={city} - crowd and fireworks ambience', str(destination)])
    decoded = run(['-loglevel', 'error', '-xerror', '-i', str(destination), '-ac', '1', '-ar', '8000', '-f', 's16le', 'pipe:1'])
    seconds = len(decoded.stdout) / 16000
    if abs(seconds - 60) > .002:
        raise RuntimeError(f'Invalid duration: {city}: {seconds}')
    measured = measurement(run(['-i', str(destination), '-af', target + ':print_format=json', '-f', 'null', '-']).stderr)
    if float(measured['input_tp']) > -3.5:
        raise RuntimeError(f'Unexpected output peak: {city}: {measured["input_tp"]}')
    records.append({
        'city': {'St Louis': 'St. Louis', 'Washington DC': 'Washington, DC'}.get(city, city),
        'file': destination.name, 'source_video_filename': source.name,
        'source_start_seconds': record['source_start_seconds'], 'duration_seconds': seconds,
        'selection_note': record['selection_note'],
        'integrated_lufs': float(measured['input_i']), 'true_peak_dbtp': float(measured['input_tp']),
        'sha256': hashlib.sha256(destination.read_bytes()).hexdigest(),
    })
    print(f'{city}: {seconds:.3f}s, {measured["input_i"]} LUFS, {measured["input_tp"]} dBTP', flush=True)

(output / 'recordings.json').write_text(json.dumps({
    'source': 'User-supplied local YouTube downloads, retained for this local test preview.',
    'processing': '80 Hz high-pass, gentle speech-band EQ, soft-knee peak compression, two-pass loudness target -23 LUFS / -4 dBTP, 0.75s fade-in and 1.5s fade-out. No source separation, synthetic crowd, looping, or silence padding.',
    'recordings': records,
}, indent=2), encoding='utf-8')
print(f'Prepared and verified {len(records)} city recordings.', flush=True)
