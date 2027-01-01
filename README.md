# POE2 เช็กราคา

ดูราคาของและคิดราคา Build ของ Path of Exile 2 จาก poe.ninja อัปเดตเองทุก 10 นาที

**เปิดใช้:** ไอคอน "POE2 Price Check" บนเดสก์ท็อป
**แก้โค้ดแล้วสร้างแอปใหม่:** ปิดแอป แล้วรัน `python build.py` (ต้องมี `pip install pywebview pyinstaller pillow numpy`)
ถ้า Claude เป็นคน build: รัน `python build.py --no-install` ใน Bash แล้ว `python build.py --install-only` ใน Terminal ของผู้ใช้ (แพ็กเกจกับ AppData ของสองฝั่งแยกกัน)
**ออกเวอร์ชันใหม่:** เพิ่ม `VERSION` ใน `update.py`, build, push, `python build.py --zip` แล้ว `gh release create v<VERSION> <ไฟล์ zip>` แอปที่ติดตั้งไว้จะเห็นเอง
**เปิดในเบราว์เซอร์ตอนแก้โค้ด:** `python server.py --port=8782`

## วิธีใช้ (ฉบับเต็มอยู่ที่ปุ่ม "วิธีใช้" ในแอป)
- **ดูราคาทีละชิ้น:** ชี้ไอเทมในเกมแล้วกด `Ctrl+C` ราคาขึ้นข้างเมาส์ ใช้ได้ทั้งชื่อไทยและอังกฤษ
- **ดูหลายชิ้น:** กด `F4` แล้วลากครอบช่องเก็บของ จับคู่จากรูปไอเทม
- **คิดราคา Build:** วางลิงก์ตัวละครจาก poe.ninja, ลิงก์ pobb.in หรือ PoB code
- **แจ้งเตือนราคา:** กดดาวที่ของ แล้วตั้งราคาในแท็บรายการโปรด ปิดหน้าต่างแล้วแอปยังเฝ้าต่อข้างนาฬิกา

## แหล่งข้อมูล
- ใช้เฉพาะ JSON API ที่ poe.ninja เปิดให้: ราคา, ลีก, สัดส่วนสาย 10 อันดับแรก
- **ห้ามดึง** `/api/protected/...` (ตัวละครรายคน) เพราะเว็บตั้งใจปิดไว้ ตัวละครให้ดึงจาก `/poe2/pob/raw/...` ที่เว็บเปิดให้โปรแกรม PoB ใช้
- ข้อมูล mod: [RePoE](https://repoe-fork.github.io/poe2/) (poe.ninja ไม่มีข้อมูลนี้)
- แท็บไอเทม / สกิล: RePoE เช่นกัน · ไฟล์เกมไม่มี mod ของ Unique (เติมจาก poe.ninja เฉพาะชิ้นที่มีราคา) ไม่มีเลเวลตัวละครที่เจมต้องใช้ ไม่มี "เวลาโจมตีเพิ่ม" ของสกิลโจมตีบางตัว และยังมีของที่ไม่ได้ออกในเกมจริงปนอยู่ · Unique ที่ poe.ninja มีแต่ RePoE ยังไม่มี แอปเติมแถวเอง (`missingUniques`) · ค้น mod ของ Unique ได้ทั้งไทยและอังกฤษ
- API เก็บแคช 10 นาที ดึงถี่กว่านี้ได้ข้อมูลเดิม (`REFRESH` ใน `ninja.py`)

## ไฟล์
| ไฟล์ | หน้าที่ |
|---|---|
| `app.py` | หน้าต่างแอป ไอคอนข้างนาฬิกา แจ้งเตือน Windows ปักไว้บนสุด |
| `build.py` | สร้าง `.exe` แล้วติดตั้งลง `%LOCALAPPDATA%\Programs\POE2 Price Check` พร้อมทางลัด |
| `server.py` | เซิร์ฟเวอร์ในเครื่อง พอร์ต 8772 |
| `update.py` `js/update.js` | แอปอัปเดตตัวเองจาก GitHub Releases · เลขเวอร์ชันอยู่ที่ `VERSION` |
| `ninja.py` | ดึงราคา แคช อัปเดตเบื้องหลัง · ของ Unique เก็บสกิลที่ให้ (`gs`) ค่าของไอเทม (`pr`) ความต้องการ (`rq`) ด้วย · เพิ่มฟิลด์ในแคชต้องเพิ่ม `FMT` |
| `pairs.py` `js/pairs.js` | บรรทัด "ขายเป็น": ราคาตรงของคู่ Exalted / Chaos / Divine ดึงเฉพาะชิ้นที่กำลังดู |
| `menu.py` | อ่านรายชื่อหมวดจากเมนูของ poe.ninja วันละครั้ง หมวดใหม่ขึ้นเอง · คำแปลไทยของหมวดเพิ่มใน `js/i18n.js` |
| `gamedata.py` | ฐานไอเทม + mod จาก RePoE เช็กเวอร์ชันใหม่ทุก 6 ชั่วโมง |
| `plandata.py` | ย่อ Passive Tree + คลาส + Gem จาก RePoE สำหรับวางแผน Build |
| `dbdata.py` | ฐานข้อมูลไอเทมและสกิลทั้งเกม (RePoE อังกฤษ + ไทย) ย่อเก็บเป็น `items.json` / `skills.json` · หมวดไอเทมอยู่ที่ `GROUPS` คลาสใหม่ไปอยู่ "อื่น ๆ" เอง · ข้อจำกัดของแหล่งข้อมูลเขียนไว้หัวไฟล์ |
| `js/items.js` `js/skills.js` `js/dbtext.js` | แท็บไอเทม (แยกหมวด + Unique + ราคา) / แท็บสกิล (ค่าตามเลเวลเจม) / ตัวช่วยคำนวณที่ใช้ร่วมกัน · รูปโหลดจาก RePoE `Art/` |
| `gametext.py` `js/gametext.js` | ข้อความเกมไทยทางการ (RePoE `Thai/`) แปลตอนแสดงผลด้วย `gt()` ข้อมูลข้างในเป็นอังกฤษเสมอ + ชื่อ Unique ทั้งเกม (`uniques`) ไว้บอกว่าชิ้นไหน poe.ninja ไม่มีราคา |
| `capture.py` | ปุ่มลัดทั้งเครื่อง + ลากครอบจอ + อ่าน Clipboard เมื่อกด Ctrl+C ในเกม (ไม่ส่งปุ่มเข้าเกม) |
| `js/help.js` | หน้าวิธีใช้ในแอป |
| `js/league.js` | เช็กลีกใหม่ทุกครึ่งชั่วโมง ขึ้นแถบถามก่อนย้าย |
| `js/words.js` `js/glossary.js` | คำเฉพาะของเกม: เส้นใต้ tooltip และไกด์ (Alt+คลิก) · คำอธิบายมาจาก RePoE `keywords`, คำที่เกมไม่มีเขียนใน `glossary.js` |
| `js/find.js` | Ctrl+F หาคำในหน้า |
| `js/thaiocr.js` | อ่านชื่อไทยจากภาพ (Tesseract.js จาก jsDelivr) ใช้คู่กับ `ocr.py` ที่อ่านอังกฤษ |
| `stack.py` `digits.json` | อ่านจำนวนในกองจากฟอนต์ตัวเลขของเกม |
| `scan.py` `ocr.py` `icons.py` | ภาพที่แคป → ชื่อ (OCR ของ Windows) + รูปไอคอนที่ตรงกัน (numpy) |
| `js/match.js` `js/scan.js` | จับคู่ผลกับราคา / แท็บแคปจอและหน้าต่างผล (`#popup`) |
| `rate.py` | อ่าน "อัตราตลาด" จากหน้าค้าเงินตราในเกมตอนกดแคป ใช้แทนราคา poe.ninja ของชิ้นนั้น |
| `history.py` | เก็บราคาวันละค่าไว้เอง 200 วัน |
| `pob.py` | อ่าน PoB code / ลิงก์ pobb.in / ลิงก์ตัวละคร poe.ninja |
| `js/pricing.js` | การคำนวณทั้งหมด (จับคู่ราคา รวมราคา Build แจ้งเตือน) |
| `js/craft.js` | กฎของ Orb / Omen / Desecrate (กระดูก) และตัวจำลองต้นทุน (ทุก mod ออกเท่ากัน เพราะเกมไม่เปิดเผยน้ำหนัก) |
| `js/itemtext.js` `js/itemview.js` | อ่านของ Rare / Magic จาก Ctrl+C: จับคู่ mod กับ Tier, ลิงก์เว็บเทรด, ส่งเข้าตัวจำลอง |
| `js/wealth.js` `js/wealthcalc.js` | มูลค่าคลัง: บันทึกยอดจาก F4 กราฟ และกำไรแยกจากของ / ราคาตลาด (เก็บใน localStorage `wealth`) |
| `js/itemedit.js` | คัสตอมไอเทมในตัวจำลองคราฟ |
| `trade.py` | รหัส mod ของเว็บเทรดทางการ (ไม่ค้นหรือดึงราคาเอง) |
| `guaranteed.py` | Essence / Alloy / Liquid ใหม่หลังแพตช์: ดึงตาราง mod จาก poe2db เอง เก็บใน `newcraft.json` |
| `js/craftauto.js` | อ่านคำอธิบายของคราฟใหม่จากไฟล์เกมแล้วสร้างกฎเอง (ต้องเข้าใจทั้งประโยค ไม่งั้นแค่เตือน) |
| `js/craftplus.js` | กฎของ Forgemark / Bloodmark, Flux, Vaal Orb, Architect's Orb, Orb of Sacrifice, Hinekora's Lock |
| `js/liquids.js` | Liquid Emotion ให้ mod อะไรกับจิวเวล สร้างด้วย `tools/essences.py` |
| `js/outcome.js` | ปุ่ม ? : ของคราฟแต่ละชิ้นออก mod อะไรได้ โอกาสเท่าไร |
| `js/essences.js` | Essence / Alloy ให้ mod อะไร สร้างด้วย `python tools/essences.py` หลังแพตช์ใหม่ (poe2db) |
| `js/extra.js` | ช่องวางของที่ PoB ไม่มีให้ เช่นของ Squire |
| `js/modlist.js` | รายการ Prefix / Suffix ทั้งหมดของแต่ละฐาน รวม mod จาก Genesis Tree (`treePool` ใน `craft.js`) |
| `js/planner.js` | คำนวณแผน Build: เส้นทาง Tree รวม Stat เทียบแผน |
| `js/tree.js` `js/chart.js` | วาด Passive Tree / กราฟราคา |
| `js/craftbase.js` | รายชื่อของคราฟที่รู้จัก ใช้เตือนเมื่อมีของใหม่หรือกฎเปลี่ยน · รองรับของใหม่: เพิ่มกฎใน `craft.js` แล้วเพิ่มชื่อที่นี่ |
| `js/main.js`, `js/core.js` | เมนู การอัปเดต ตัวช่วยแสดงผล |
| `js/prices.js` `movers.js` `cost.js` `plan.js` `sim.js` `classes.js` `watch.js` `convert.js` | หนึ่งไฟล์ต่อหนึ่งแท็บ |
| `js/i18n.js` | ข้อความไทย / อังกฤษ |
| `%LOCALAPPDATA%\POE2NinjaTH` | ข้อมูลของแอป: ราคาล่าสุด รายการโปรด Build ที่บันทึก (รันจากโค้ดใช้ `userdata/`) |

## ทดสอบ
`node --test tests/*.test.js` และ `python -m unittest discover tests`
