import json, os, subprocess
base = r"D:\ChatGPT\知乎\.runtime\video"
ff = r"D:\ChatGPT\知乎\.runtime\tools\package\ffmpeg.exe"
src = os.path.join(base, "src-original.mp4")
plan = json.load(open(os.path.join(base, "cut-plan.json"), encoding="utf-8"))
os.makedirs(os.path.join(base, "parts"), exist_ok=True)
lines = []
for i, c in enumerate(plan["clips"]):
    a, b = c["start"], c["end"]
    # cut-plan already stores output timings; source timings are in make_cut.py CLIPS
    pass
CLIPS = [(0.0,9.0),(18.0,26.0),(34.0,44.0),(44.0,52.0),(62.0,70.0),(92.0,104.0),
         (114.0,122.0),(126.0,136.0),(145.0,152.0),(168.0,182.0),(198.0,210.0),
         (230.0,244.0),(305.0,318.0),(336.0,344.0)]
for i, (a, b) in enumerate(CLIPS):
    out = os.path.join(base, "parts", f"p{i:02d}.mp4")
    cmd = [ff, "-hide_banner", "-loglevel", "error", "-y", "-i", src, "-ss", str(a), "-t", str(b - a),
           "-vf", "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2:color=0x0B0F19,setsar=1,fps=30",
           "-c:v", "libx264", "-preset", "veryfast", "-crf", "20", "-pix_fmt", "yuv420p", "-an", out]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    if r.returncode != 0:
        print("clip", i, "failed"); print(r.stderr[-800:]); raise SystemExit(1)
    lines.append(f"file '{out.replace(chr(92), '/')}'")
lst = os.path.join(base, "parts", "list.txt")
open(lst, "w", encoding="utf-8").write("\n".join(lines) + "\n")
final = os.path.join(base, "cut.mp4")
r = subprocess.run([ff, "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0",
                    "-i", lst, "-c", "copy", final], capture_output=True, text=True, encoding="utf-8", errors="replace")
if r.returncode != 0:
    print(r.stderr[-1500:]); raise SystemExit(1)
print("done", round(os.path.getsize(final)/1024/1024, 1), "MB")