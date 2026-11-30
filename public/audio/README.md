# คู่มือใส่แพ็คเก็ตเสียงจริง (Audio Pack) ให้เกมใช้แทนเสียงสังเคราะห์

นำไฟล์เสียงจริง (`.mp3`, `.ogg`, หรือ `.wav`) มาวางในโฟลเดอร์ `public/audio/sfx/`, `public/audio/ambience/`, `public/audio/bgm/` แล้วระบุพาธใน `public/audio/manifest.json` เช่น:

```json
{
  "sfx": {
    "thunder": "./audio/sfx/thunder.mp3",
    "footstep_concrete": "./audio/sfx/footstep_concrete.mp3",
    "palanquin_drum": "./audio/sfx/khuang_drum.mp3"
  },
  "ambience": {
    "rain_loop": "./audio/ambience/thai_rain_loop.ogg",
    "forest_night": "./audio/ambience/night_forest_crickets.ogg"
  },
  "bgm": {
    "lanna_ambient": "./audio/bgm/lanna_sueng_khlui.mp3",
    "lanna_temple": "./audio/bgm/lanna_wat_bell.mp3"
  }
}
```

## แหล่งดาวน์โหลดเสียงฟรีถูกลิขสิทธิ์ (CC0 / Royalty-Free)
1. **Freesound.org** (เลือกตัวกรอง License = `Creative Commons 0`) — ค้นหา: `rain loop`, `forest night`, `thunder`, `wood footstep`, `door creak`, `khlui flute`, `thai temple bell`
2. **Kenney.nl Audio Packs** (`CC0` 100%) — มี Foley / UI / RPG Audio Pack แจกฟรีโหลดทีเดียวครบ
3. **Soniss GDC Game Audio Bundle** (แจกฟรีหลาย GB เป็นประจำทุกปี) — เสียงบรรยากาศ ฝน ลม ป่า ฝีเท้าคุณภาพระดับเกม AAA
4. **Pixabay Sound Effects & Music** — เสียงธรรมชาติ ดนตรีล้านนา/ไทย/พิณ/แคน (ดาวน์โหลด `.mp3` วางแล้วแก้ `manifest.json` ได้เลย)
