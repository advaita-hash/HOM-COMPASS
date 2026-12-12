# Premium free for 4 weeks: 10 s promo (1080×1920)

The film is `film.html`, a pure function of time (`window.seek(t)`, closed-form springs).
The score is synthesised by `music.mjs` (120 BPM, D major); every hit is on the beat grid (`beats.json`).

```bash
OUT=/tmp/promo
node marketing/premium-promo/music.mjs $OUT                     # score.wav + beats.json
ffmpeg -i $OUT/score.wav -af loudnorm=I=-14:TP=-1:print_format=json -f null -   # measure, then:
ffmpeg -i $OUT/score.wav -af "loudnorm=I=-14:TP=-1:LRA=7:measured_I=…:measured_TP=…:measured_LRA=…:measured_thresh=…:offset=…:linear=true" -ar 48000 $OUT/score-14.wav
node marketing/premium-promo/render.mjs $OUT/frames frames      # 300 PNG frames (beats: one per beat)
ffmpeg -framerate 30 -i "$OUT/frames/f%04d.png" -i $OUT/score-14.wav -c:v libx264 -preset slow -crf 16 \
  -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart -shortest marketing/premium-free-4-weeks.mp4
```
