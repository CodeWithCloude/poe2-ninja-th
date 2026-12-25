# POE2 เช็กราคา

ดูราคาของและคิดราคา Build ของ Path of Exile 2 จาก poe.ninja อัปเดตเองทุก 10 นาที

**เปิดใช้:** ดับเบิลคลิก `เปิดโปรแกรม.bat` (ต้องมี Python 3.11 ขึ้นไป ไม่ต้องลงอะไรเพิ่ม)
**ปิด:** ปิดหน้าต่าง "POE2 Price Check" ที่ย่ออยู่บนแถบงาน

## แหล่งข้อมูล
- ใช้เฉพาะ JSON API ที่ poe.ninja เปิดให้: ราคา, ลีก, สัดส่วนสาย 10 อันดับแรก
- **ห้ามดึง** `/api/protected/...` (ตัวละครรายคน) เพราะเว็บตั้งใจปิดไว้ ใช้ PoB code / pobb.in แทน
- API เก็บแคช 10 นาที ดึงถี่กว่านี้ได้ข้อมูลเดิม (`REFRESH` ใน `ninja.py`)

## ไฟล์
| ไฟล์ | หน้าที่ |
|---|---|
| `server.py` | เซิร์ฟเวอร์ในเครื่อง พอร์ต 8772 |
| `ninja.py` | ดึงราคา แคช อัปเดตเบื้องหลัง · หมวดใหม่เพิ่มที่ `EXCHANGE` / `STASH` และชื่อใน `js/i18n.js` |
| `pob.py` | อ่าน PoB code / ลิงก์ pobb.in |
| `js/pricing.js` | การคำนวณทั้งหมด (จับคู่ราคา รวมราคา Build แจ้งเตือน) |
| `js/main.js`, `js/core.js` | เมนู การอัปเดต ตัวช่วยแสดงผล |
| `js/prices.js` `movers.js` `cost.js` `classes.js` `watch.js` `convert.js` | หนึ่งไฟล์ต่อหนึ่งแท็บ |
| `js/i18n.js` | ข้อความไทย / อังกฤษ |
| `userdata/cache/` | ราคาล่าสุด (ลบได้) |

รายการโปรดและ Build ที่บันทึกไว้เก็บในเบราว์เซอร์ (localStorage)

## ทดสอบ
`node --test tests/pricing.test.js` และ `python -m unittest discover tests`
