"""
PianoHelper.exe pro GitHub release: prehravac (web/dist) + server.py v jednom souboru (PyInstaller).
Dvojklik spusti server a otevre prohlizec; skladby cte ze slozky songs vedle exe.

    py -m venv output/venv-exe && output/venv-exe/Scripts/pip install pyinstaller
    output/venv-exe/Scripts/python tools/build_exe.py        -> output/exe/PianoHelper.exe

Do exe jdou jen skladby z gitu (demo): prevedene skladby jsou osobni a repo je verejne.
"""
import os
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'output')
STAGE = os.path.join(OUT, 'exe-stage', 'dist')

subprocess.run('npm run build', shell=True, cwd=ROOT, check=True)
shutil.rmtree(os.path.join(OUT, 'exe-stage'), ignore_errors=True)
shutil.copytree(os.path.join(ROOT, 'web', 'dist'), STAGE)
tracked = subprocess.run(['git', 'ls-files', 'web/public/songs'], cwd=ROOT, capture_output=True, text=True,
                         check=True).stdout.split()
keep = {os.path.basename(p) for p in tracked}
for name in os.listdir(os.path.join(STAGE, 'songs')):
    if name not in keep:
        os.remove(os.path.join(STAGE, 'songs', name))
subprocess.run([sys.executable, '-m', 'PyInstaller', '--onefile', '--noconfirm', '--name', 'PianoHelper',
                '--add-data', f'{STAGE}{os.pathsep}web/dist',
                '--distpath', os.path.join(OUT, 'exe'), '--workpath', os.path.join(OUT, 'exe-build'),
                '--specpath', os.path.join(OUT, 'exe-build'), os.path.join(ROOT, 'server.py')], check=True)
print('->', os.path.join(OUT, 'exe', 'PianoHelper.exe'), 'skladby:', sorted(keep))
