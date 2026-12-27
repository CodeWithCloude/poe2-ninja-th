// หน้าวิธีใช้: [ไทย, อังกฤษ]
import { esc, prefs } from "./core.js";
import { t } from "./i18n.js";
import { version } from "./update.js";

const H = [
  [["ดูราคาระหว่างเล่น", "Prices while you play"], [
    [["ชี้ไอเทมในเกมแล้วกด Ctrl+C", "Hover an item in game and press Ctrl+C"], ["ราคาขึ้นข้างเมาส์ อ่านชื่อไทยได้ และรู้จำนวนในกอง เหมาะกับดูทีละชิ้น หน้าต่างปิดเอง ถ้าอยากให้อยู่ต่อให้เอาเมาส์ไปชี้", "The price appears next to the mouse, with the stack size counted. The window closes by itself unless you hover it."]],
    [["กดปุ่มลัดแคปจอ (ปกติ F4)", "Press the capture hotkey (F4 by default)"], ["ลากครอบของหลายชิ้นเพื่อดูราคารวม หรือคลิกชิ้นเดียว ใช้ได้กับของที่กด Ctrl+C ไม่ได้ เช่นรายการรางวัลที่มีแต่ชื่อ หรือภาพบนเว็บ ครอบเฉพาะส่วนที่อยากดู จะเร็วและแม่นกว่าครอบทั้งจอ", "Drag around several items for a total, or click one. Works on reward lists that only show names, and on web pages. A tight selection is faster and more accurate than the whole screen."]],
    [["ปักไว้บนสุด", "Keep on top"], ["ปุ่มมุมขวาบน ให้หน้าต่างแอปลอยเหนือเกม", "The button at the top right keeps the app above the game."]]]],
  [["คิดราคา Build", "Price a build"], [
    [["วางลิงก์ตัวละครจาก poe.ninja, ลิงก์ pobb.in หรือ PoB code", "Paste a poe.ninja character link, a pobb.in link or a PoB code"], ["ของ Rare ไม่มีราคากลาง ให้ใส่ราคาเองในช่อง ติ๊ก \"มีแล้ว\" เพื่อตัดชิ้นที่มีออกจากยอด", "Rares have no market price, so type your own. Tick items you already own to leave them out."]],
    [["Build ที่มี Squire", "Builds with a Squire"], ["กด Copy ที่ของ Squire ในหน้า poe.ninja แล้ววางในช่องของเพิ่มเองทีละชิ้น", "Press Copy on each Squire item on poe.ninja and paste it into the extra items box."]],
    [["บันทึก Build", "Save the build"], ["ราคาจะอัปเดตเอง และบอกว่าขึ้นหรือลงเท่าไรตั้งแต่วันที่บันทึก", "Its price keeps updating and shows the change since you saved it."]]]],
  [["วางแผน Build", "Plan a build"], [
    [["เริ่มจาก Build ที่ชอบแล้วกดทำสำเนา", "Start from a build you like, then duplicate it"], ["แก้สำเนาแล้วเปิด \"เทียบแผน\" จะเห็นว่าต้องซื้อเพิ่มอะไรและเท่าไร", "Edit the copy, then open Compare to see what you still need to buy."]],
    [["Passive Tree", "Passive tree"], ["คลิกโหนดไกล ๆ ได้เลย แอปลงแต้มตามทางสั้นสุดให้ คลิกซ้ำเพื่อถอน", "Click any node to take the shortest path to it; click again to remove."]]]],
  [["จำลองคราฟ", "Craft simulator"], [
    [["mod ทั้งหมดที่ออกได้", "All possible mods"], ["เลือกฐานและ Item Level แล้วดู Prefix กับ Suffix ทุกตัว กดที่ mod เพื่อดูทุก Tier และ Item Level ที่ต้องใช้ mod ที่มาจาก Essence, Alloy, Desecrate หรือ Genesis Tree แยกหมวดไว้ด้านล่าง", "Pick a base and item level to see every prefix and suffix. Click a mod for its tiers and required levels. Mods from essences, Desecrate or the Genesis Tree are grouped below."]],
    [["คัสตอมไอเทมเอง", "Build your own item"], ["กด \"แก้ไอเทมเอง\" เพื่อเลือก mod, Tier และค่าตัวเลข หรือวางไอเทมจาก Ctrl+C แล้วคราฟต่อจากตรงนั้น", "Press Edit item to choose mods, tiers and values, or paste an item from Ctrl+C, then craft from there."]],
    [["กด ? ดูว่าออกอะไรได้", "Press ? to see outcomes"], ["ในกดคราฟเอง ปุ่ม ? ข้าง Orb, Omen, กระดูก, Catalyst, Essence และ Alloy บอก mod ที่ออกได้กับไอเทมที่กำลังทำ พร้อมโอกาส", "In Craft by hand, the ? next to each orb, omen, bone, catalyst, essence and alloy lists the mods it can give your current item, with chances."]],
    [["Reforge, Flux, Corrupt และจิวเวล", "Reforge, flux, corruption and jewels"], ["เลือกประเภท Jewel เพื่อคราฟจิวเวลด้วย Liquid Emotion ได้ ส่วน Forgemark ให้เลือก mod ที่จะเปลี่ยนก่อน แล้วกด Reforge", "Pick the Jewel class to craft jewels with Liquid Emotions. For Forgemarks, choose the mods to replace, then press Reforge."]],
    [["ใช้ Omen", "Using omens"], ["ในกดคราฟเอง ติ๊ก Omen ก่อน แล้วกด Orb หรือกระดูกที่อยู่หัวกลุ่ม Omen นั้น ใช้แล้วติ๊กจะหายไปเอง", "In Craft by hand, tick the omen first, then use the orb or bone named above its group. The tick clears once it is spent."]],
    [["Desecrate", "Desecrate"], ["ทำของให้เป็น Rare กดกระดูก แล้วกดเปิดดูบนไอเทม เลือกได้ 1 ใน 3 mod", "Make the item Rare, use a bone, then press Reveal on the item and pick one of three mods."]],
    [["หาวิธีที่ถูกสุด", "Find the cheapest way"], ["เลือก mod ที่อยากได้ 1-3 อัน แล้วกดจำลอง ยิ่งเลือกเยอะหรือ Tier สูง ยิ่งแพงขึ้นเร็วมาก", "Pick one to three mods and simulate. More mods or higher tiers get expensive quickly."]],
    [["ตัวเลขเป็นค่าประเมิน", "The numbers are estimates"], ["เกมไม่เปิดเผยโอกาสออกของ mod ใช้เทียบว่าวิธีไหนคุ้มกว่า แล้วเผื่องบไว้", "The game does not publish mod odds. Use it to compare methods and leave some margin."]]]],
  [["ซื้อขายให้คุ้ม", "Trade smarter"], [
    [["ดูว่าวันนี้ได้กำไรเท่าไร", "See what you earned today"], ["กด F4 ครอบของแล้วกดบันทึกยอดก่อนเริ่มเล่น เล่นเสร็จบันทึกอีกครั้งด้วยชื่อเดิม แท็บมูลค่าคลังบอกว่าได้จากของเท่าไร จากราคาตลาดเท่าไร ถ้าย้ายของข้ามที่เก็บ ให้บันทึกทั้งสองที่", "Press F4, drag around your items and press Save value before you play, then again afterwards with the same name. The Net worth tab splits the change into items and market prices. If you move items between places, save both."]],
    [["ตั้งแจ้งเตือนในรายการโปรด", "Set alerts in the watchlist"], ["กดดาวที่ของ แล้วใส่ราคาเป้า ปิดหน้าต่างได้ แอปเฝ้าต่อข้างนาฬิกา", "Star an item and set a target price. You can close the window; the app keeps watching from the tray."]],
    [["กด Ctrl+C ที่ของ Rare", "Press Ctrl+C on a Rare item"], ["แอปบอก Tier ของแต่ละ mod ช่องที่ว่าง เปิดเว็บเทรดพร้อมกรอก mod ให้ และส่งไปคราฟต่อได้", "Shows the tier of each mod and the open slots, opens the trade site with the mods filled in, and can send the item to the craft simulator."]],
    [["คำที่มีเส้นใต้คือคำเฉพาะของเกม", "Underlined words are game terms"], ["ชี้ค้างไว้จะขึ้นคำอธิบาย Alt+คลิกเปิดไกด์ด้านขวา หรือกดปุ่มคำศัพท์มุมขวาบนเพื่อค้นเอง คำอธิบายมาจากตัวเกม", "Hover to read what one means, or Alt+click to open the guide on the right. The Glossary button at the top right searches them all. The texts come from the game itself."]],
    [["กด Ctrl+F เพื่อหาคำ", "Press Ctrl+F to find text"], ["ใช้ได้ทุกแท็บ Enter ไปคำถัดไป Shift+Enter ย้อนกลับ Esc ปิด ในแท็บราคาจะพาไปช่องค้นหาซึ่งหาได้ทุกชิ้น กดซ้ำอีกครั้งเพื่อหาเฉพาะในหน้า", "Works on every tab. Enter goes to the next match, Shift+Enter goes back, Esc closes. On the Prices tab it jumps to the search box, which covers every item; press it again to search only the page."]],
    [["ดูกราฟก่อนซื้อ", "Check the chart first"], ["คลิกที่ของในหน้าราคาเพื่อดูราคาย้อนหลัง ของที่ขึ้นว่า \"คนขายน้อย\" ราคาเชื่อได้ยาก", "Click an item to see its history. Prices marked as thinly traded are unreliable."]],
    [["ราคาสดจากในเกม", "Live price from the game"], ["poe.ninja ให้ค่าเฉลี่ยของวัน ของที่ราคาแกว่งแรงจึงไม่ตรงกับในเกม เปิดหน้าค้าเงินตรา เลือกของกับเงินให้ขึ้น \"อัตราตลาด\" แล้วกดปุ่มแคปที่ของชิ้นนั้น แอปจะใช้อัตราบนจอแทน และเขียนว่า \"ในเกมตอนนี้\"", "poe.ninja gives a daily average, so volatile items differ from the game. Open the currency exchange, pick the item and the currency so the market ratio shows, then capture that item. The app uses the ratio on screen and marks it \"In game now\"."]],
    [["เลือกเงินที่รับให้คุ้ม", "Pick the currency you sell for"], ["ของชิ้นเดียวกันขายเป็น Exalted, Chaos หรือ Divine ได้มูลค่าไม่เท่ากัน บรรทัด \"ขายเป็น\" บอกยอดของแต่ละเงิน สีเขียวคุ้มสุด ราคาตัวใหญ่มาจากคู่เงินที่ซื้อขายกันมากสุด จึงอาจไม่ตรงกับหน้าค้าเงินตราถ้าเลือกเงินอื่น", "The same item can be worth more in Exalted, Chaos or Divine. The \"Sells for\" line shows each one, with the best in green. The main price comes from the most traded pair, so it can differ from the in-game exchange when you pick another currency."]],
    [["เทียบกับเว็บเทรดก่อนขายของแพง", "Check the trade site before selling expensive items"], ["ราคาในแอปเป็นราคากลาง Unique ที่ roll สูงขายได้แพงกว่านี้", "Prices here are market averages; well-rolled uniques sell for more."]]]],
  [["อัปเดตและปิดแอป", "Updating and closing"], [
    [["มีเวอร์ชันใหม่จะมีแถบขึ้นด้านบน", "A bar appears when there is a new version"], ["กดอัปเดตแล้วแอปจะดาวน์โหลด ปิด และเปิดใหม่เอง ไม่กดก็ใช้ตัวเดิมต่อได้ ราคาและข้อมูลที่บันทึกไว้ไม่หาย", "Press Update and the app downloads, closes and reopens by itself. Your saved data stays."]],
    [["กด X แล้วแอปยังทำงาน", "The app keeps running after X"], ["ปิดจริงให้คลิกขวาที่ไอคอนข้างนาฬิกาแล้วเลือกปิดโปรแกรม หรือปิดการย่อได้ในแท็บรายการโปรด", "Right-click the tray icon to quit, or turn this off in the watchlist tab."]]]],
];
export function render(el) {
  const l = prefs.lang === "en" ? 1 : 0;
  el.className = "page help";
  el.innerHTML = H.map(([h, rows]) => `<section><h3>${esc(h[l])}</h3><dl>${rows.map(([a, b]) => `<dt>${esc(a[l])}</dt><dd>${esc(b[l])}</dd>`).join("")}</dl></section>`).join("") + (version() ? `<p class="dim small">${t("upVersion", esc(version()))}</p>` : "");
}
export const update = () => {};
