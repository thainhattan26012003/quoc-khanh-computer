// Generates seed/products.sample.json from the compact tables below.
// Run: node seed/generate-sample.mjs   (the committed JSON is what `pnpm seed:sample` reads)
// Prices are reference prices in million VND (rounded to 10.000 VND). Images are left empty on purpose:
// the shop owner adds `imageUrls` later (official manufacturer images).
import { writeFileSync } from 'node:fs'

const stripVi = (s) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

const R = (k, label, unit) => ({ key: k, label, kind: 'range', unit })
const E = (k, label) => ({ key: k, label, kind: 'enum' })
const LAPTOP_DEFS = [E('cpu', 'CPU'), E('ram', 'RAM'), E('storage', 'Ổ cứng'), R('screen', 'Màn hình', 'inch')]
const PC_DEFS = [E('cpu', 'CPU'), E('ram', 'RAM'), E('storage', 'Ổ cứng')]

// code, name, parent, theme, defs, prefix, warranty, rows
// row: [brand, model, priceMillion, attrValues[], shortSpecs, flags?]   flags: ct (contact for price), pc10|15|20|30, hot, new, s0, s0p, s2, cmp
const tree = [
  { name: 'Laptop', theme: 'light', children: [
    { code: 'LVP', name: 'Laptop văn phòng', defs: LAPTOP_DEFS, prefix: 'Laptop', war: 24, rows: [
      ['Dell', 'Inspiron 15 3530', 14.49, ['Core i5', '16GB', '512GB', 15.6], 'i5-1334U · 16GB · 512GB'],
      ['HP', '15-fd0235TU', 13.29, ['Core i5', '8GB', '512GB', 15.6], 'i5-1334U · 8GB · 512GB'],
      ['Lenovo', 'IdeaPad Slim 3 15IRH10', 15.99, ['Core i5', '16GB', '512GB', 15.6], 'i5-13420H · 16GB · 512GB'],
      ['Acer', 'Aspire 5 A515-58P', 12.99, ['Core i3', '8GB', '256GB', 15.6], 'i3-1315U · 8GB · 256GB'],
      ['ASUS', 'Vivobook 15 X1504VA', 13.99, ['Core i5', '16GB', '512GB', 15.6], 'i5-1335U · 16GB · 512GB'],
      ['ASUS', 'Vivobook Go 15 E1504FA', 10.99, ['Ryzen 5', '8GB', '512GB', 15.6], 'R5-7520U · 8GB · 512GB'],
      ['MSI', 'Modern 14 C13M', 12.49, ['Core i5', '16GB', '512GB', 14]],
      ['Dell', 'Vostro 3520', 14.99, ['Core i5', '8GB', '512GB', 15.6], 'i5-1235U · 8GB · 512GB'],
      ['HP', 'ProBook 440 G10', 18.49, ['Core i5', '16GB', '512GB', 14], 'i5-1335U · 16GB · 512GB'],
      ['Lenovo', 'ThinkPad E14 Gen 6', 19.99, ['Core Ultra 5', '16GB', '512GB', 14], 'Ultra 5 125U · 16GB · 512GB'],
      ['Acer', 'Aspire Lite 14 AL14-52M', 11.49, ['Core i3', '8GB', '256GB', 14], 'i3-N305 · 8GB · 256GB'],
      ['ASUS', 'ExpertBook B1 B1402CVA', 16.49, ['Core i5', '16GB', '512GB', 14], 'i5-1335U · 16GB · 512GB'],
      ['HP', 'Pavilion 15-eg3xxx', 16.99, ['Core i7', '16GB', '512GB', 15.6], 'i7-1355U · 16GB · 512GB'],
      ['Lenovo', 'V15 G4 IRU', 11.99, ['Core i3', '8GB', '256GB', 15.6], 'i3-1315U · 8GB · 256GB'],
    ] },
    { code: 'LGM', name: 'Laptop gaming', defs: LAPTOP_DEFS, prefix: 'Laptop gaming', war: 24, rows: [
      ['ASUS', 'TUF Gaming F15 FX507ZC4', 20.99, ['Core i5', '16GB', '512GB', 15.6], 'i5-12500H · RTX 3050 · 16GB'],
      ['ASUS', 'TUF Gaming A15 FA506NF', 18.49, ['Ryzen 5', '16GB', '512GB', 15.6], 'R5-7535HS · RTX 2050 · 16GB'],
      ['ASUS', 'ROG Strix G16 G614JV', 39.99, ['Core i7', '16GB', '1TB', 16], 'i7-13650HX · RTX 4060 · 16GB'],
      ['ASUS', 'ROG Zephyrus G14 GA403', 48.99, ['Ryzen 9', '32GB', '1TB', 14], 'R9-8945HS · RTX 4060 · 32GB', 'ct'],
      ['MSI', 'Thin 15 B12UC', 17.99, ['Core i5', '16GB', '512GB', 15.6], 'i5-12450H · RTX 3050 · 16GB'],
      ['MSI', 'Katana 15 B13VFK', 26.99, ['Core i7', '16GB', '512GB', 15.6], 'i7-13620H · RTX 4060 · 16GB'],
      ['MSI', 'Cyborg 15 A12VF', 22.49, ['Core i7', '16GB', '512GB', 15.6], 'i7-12650H · RTX 4060 · 16GB'],
      ['Acer', 'Nitro V ANV15-51', 22.99, ['Core i5', '16GB', '512GB', 15.6], 'i5-13420H · RTX 4050 · 16GB'],
      ['Acer', 'Predator Helios Neo 16', 36.99, ['Core i7', '16GB', '1TB', 16], 'i7-14700HX · RTX 4060 · 16GB'],
      ['Lenovo', 'LOQ 15IAX9', 24.99, ['Core i5', '16GB', '512GB', 15.6], 'i5-12450HX · RTX 3050 · 16GB'],
      ['Lenovo', 'Legion 5 15IRX10', 42.99, ['Core i7', '32GB', '1TB', 15.1], 'i7-14650HX · RTX 5060 · 32GB'],
      ['Dell', 'G15 5530', 28.99, ['Core i7', '16GB', '512GB', 15.6], 'i7-13650HX · RTX 4050 · 16GB'],
      ['HP', 'Victus 15-fa1xxx', 21.49, ['Core i5', '16GB', '512GB', 15.6], 'i5-12450H · RTX 3050 · 16GB'],
      ['Gigabyte', 'G5 KF5', 23.49, ['Core i5', '16GB', '512GB', 15.6], 'i5-13500H · RTX 4060 · 16GB'],
    ] },
    { code: 'LDH', name: 'Laptop đồ họa', defs: LAPTOP_DEFS, prefix: 'Laptop', war: 24, rows: [
      ['ASUS', 'Vivobook Pro 15 OLED N6506', 32.99, ['Core Ultra 7', '16GB', '1TB', 15.6], 'Ultra 7 155H · RTX 4050 · OLED'],
      ['ASUS', 'ProArt P16 H7606', 59.99, ['Ryzen 9', '32GB', '1TB', 16], 'R9 HX 370 · RTX 4060 · OLED 4K', 'ct'],
      ['Dell', 'XPS 15 9530', 49.99, ['Core i7', '16GB', '512GB', 15.6], 'i7-13700H · RTX 4050 · 3.5K OLED'],
      ['Dell', 'Precision 3581', 45.99, ['Core i7', '32GB', '1TB', 15.6], 'i7-13700H · RTX A1000 · 32GB'],
      ['Lenovo', 'ThinkPad P1 Gen 7', 69.99, ['Core Ultra 7', '32GB', '1TB', 16], 'Ultra 7 155H · RTX 2000 Ada', 'ct'],
      ['Lenovo', 'Yoga Pro 9i 16IMH9', 52.99, ['Core Ultra 9', '32GB', '1TB', 16], 'Ultra 9 185H · RTX 4060 · Mini LED'],
      ['MSI', 'Creator M16 HX', 54.99, ['Core i9', '32GB', '1TB', 16], 'i9-14900HX · RTX 4070 · 32GB'],
      ['MSI', 'Creator Z17 HX Studio', 79.99, ['Core i9', '64GB', '2TB', 17], 'i9-13950HX · RTX 4080 · QHD+ 165Hz'],
      ['Apple', 'MacBook Pro 14 M4 Pro', 52.99, ['Apple M4', '24GB', '512GB', 14.2], 'M4 Pro 12 nhân · 24GB · 512GB'],
      ['Apple', 'MacBook Pro 16 M4 Max', 89.99, ['Apple M4', '36GB', '1TB', 16.2], 'M4 Max 14 nhân · 36GB · 1TB'],
      ['HP', 'ZBook Power G10', 41.99, ['Core i7', '32GB', '512GB', 15.6], 'i7-13700H · RTX A1000 · 32GB'],
      ['Acer', 'ConceptD 5 CN516', 43.99, ['Core i7', '32GB', '1TB', 16], 'i7-12700H · RTX 3070 Ti · 4K'],
    ] },
    { code: 'LMN', name: 'Laptop mỏng nhẹ', defs: LAPTOP_DEFS, prefix: 'Laptop', war: 24, rows: [
      ['Apple', 'MacBook Air 13 M4', 25.99, ['Apple M4', '16GB', '256GB', 13.6], 'M4 · 16GB · 256GB'],
      ['Apple', 'MacBook Air 15 M4', 31.99, ['Apple M4', '16GB', '512GB', 15.3], 'M4 · 16GB · 512GB'],
      ['ASUS', 'Zenbook 14 OLED UX3405', 27.99, ['Core Ultra 7', '16GB', '1TB', 14], 'Ultra 7 155H · 16GB · 1TB OLED'],
      ['ASUS', 'Zenbook S 14 UX5406', 39.99, ['Core Ultra 7', '32GB', '1TB', 14], 'Ultra 7 258V · 32GB · 1TB OLED'],
      ['Dell', 'XPS 13 9345', 42.99, ['Snapdragon X', '16GB', '512GB', 13.4], 'Snapdragon X Elite · 16GB · 512GB'],
      ['Dell', 'Inspiron 14 Plus 7440', 23.99, ['Core Ultra 7', '16GB', '512GB', 14], 'Ultra 7 155H · 16GB · 512GB'],
      ['HP', 'Spectre x360 14', 44.99, ['Core Ultra 7', '16GB', '1TB', 14], 'Ultra 7 155H · 16GB · 1TB OLED'],
      ['HP', 'Envy x360 14-fa0', 24.49, ['Ryzen 7', '16GB', '512GB', 14], 'R7-8840HS · 16GB · 512GB'],
      ['Lenovo', 'Yoga Slim 7i Aura 15', 33.99, ['Core Ultra 7', '16GB', '1TB', 15.3], 'Ultra 7 258V · 16GB · 1TB'],
      ['Lenovo', 'ThinkPad X1 Carbon Gen 12', 49.99, ['Core Ultra 7', '32GB', '1TB', 14], 'Ultra 7 155U · 32GB · 1TB'],
      ['LG', 'Gram 14 2024 14Z90S', 29.99, ['Core Ultra 5', '16GB', '512GB', 14], 'Ultra 5 125H · 16GB · 512GB'],
      ['Acer', 'Swift Go 14 SFG14-73', 21.99, ['Core Ultra 5', '16GB', '512GB', 14], 'Ultra 5 125H · 16GB · 512GB'],
      ['MSI', 'Prestige 13 AI Evo', 28.99, ['Core Ultra 7', '32GB', '1TB', 13.3], 'Ultra 7 155H · 32GB · 1TB'],
    ] },
  ] },
  { name: 'PC', theme: 'light', children: [
    { code: 'PVP', name: 'PC văn phòng', defs: PC_DEFS, prefix: 'PC', war: 36, rows: [
      ['QK Computer', 'Office Basic i3-12100 / 8GB / 256GB', 8.99, ['Core i3', '8GB', '256GB'], 'i3-12100 · 8GB · 256GB SSD', 'pc10'],
      ['QK Computer', 'Office Plus i5-12400 / 16GB / 512GB', 11.99, ['Core i5', '16GB', '512GB'], 'i5-12400 · 16GB · 512GB SSD'],
      ['QK Computer', 'Office Pro Ryzen 5 5600G / 16GB / 512GB', 11.49, ['Ryzen 5', '16GB', '512GB'], 'R5-5600G · 16GB · 512GB SSD'],
      ['QK Computer', 'Kế toán i3-13100 / 16GB / 512GB', 9.99, ['Core i3', '16GB', '512GB'], 'i3-13100 · 16GB · 512GB SSD'],
      ['QK Computer', 'Văn phòng Ryzen 5 4600G / 8GB / 256GB', 7.99, ['Ryzen 5', '8GB', '256GB'], 'R5-4600G · 8GB · 256GB SSD'],
      ['QK Computer', 'Học online i3-10105 / 8GB / 256GB', 6.99, ['Core i3', '8GB', '256GB'], 'i3-10105 · 8GB · 256GB SSD'],
      ['QK Computer', 'Office i5-13400 / 16GB / 1TB', 13.99, ['Core i5', '16GB', '1TB'], 'i5-13400 · 16GB · 1TB SSD'],
      ['QK Computer', 'Doanh nghiệp i7-13700 / 32GB / 1TB', 19.99, ['Core i7', '32GB', '1TB'], 'i7-13700 · 32GB · 1TB SSD'],
      ['QK Computer', 'Mini Office Ryzen 7 5700G / 16GB / 512GB', 12.99, ['Ryzen 7', '16GB', '512GB'], 'R7-5700G · 16GB · 512GB SSD'],
      ['QK Computer', 'Thiết kế cơ bản i5-14400 / 16GB / 512GB', 14.99, ['Core i5', '16GB', '512GB'], 'i5-14400 · 16GB · 512GB SSD'],
    ] },
    { code: 'PGM', name: 'PC gaming', theme: 'accent', defs: PC_DEFS, prefix: 'PC gaming', war: 36, rows: [
      ['QK Computer', 'Gaming Starter i5-12400F / RTX 3050 / 16GB', 15.49, ['Core i5', '16GB', '512GB'], 'i5-12400F · RTX 3050 · 16GB', 'pc15'],
      ['QK Computer', 'Gaming Mid i5-13400F / RTX 4060 / 16GB', 20.49, ['Core i5', '16GB', '512GB'], 'i5-13400F · RTX 4060 · 16GB', 'pc20'],
      ['QK Computer', 'Gaming High i7-14700F / RTX 4070 Super / 32GB', 30.99, ['Core i7', '32GB', '1TB'], 'i7-14700F · RTX 4070 Super · 32GB', 'pc30'],
      ['QK Computer', 'Gaming Ryzen 5 5600 / RTX 3060 / 16GB', 17.99, ['Ryzen 5', '16GB', '512GB'], 'R5-5600 · RTX 3060 · 16GB'],
      ['QK Computer', 'Gaming Ryzen 7 7800X3D / RTX 4070 Ti Super / 32GB', 45.99, ['Ryzen 7', '32GB', '1TB'], 'R7-7800X3D · RTX 4070 Ti S · 32GB'],
      ['QK Computer', 'Gaming Ryzen 5 7600 / RX 7600 / 16GB', 18.99, ['Ryzen 5', '16GB', '512GB'], 'R5-7600 · RX 7600 · 16GB'],
      ['QK Computer', 'Gaming i5-14600KF / RTX 4060 Ti / 32GB', 27.49, ['Core i5', '32GB', '1TB'], 'i5-14600KF · RTX 4060 Ti · 32GB'],
      ['QK Computer', 'Gaming i9-14900K / RTX 4090 / 64GB', 99.99, ['Core i9', '64GB', '2TB'], 'i9-14900K · RTX 4090 · 64GB', 'ct'],
      ['QK Computer', 'Gaming Ryzen 9 7900X / RTX 4080 Super / 32GB', 58.99, ['Ryzen 9', '32GB', '2TB'], 'R9-7900X · RTX 4080 Super · 32GB'],
      ['QK Computer', 'Esports i3-12100F / GTX 1650 / 8GB', 11.49, ['Core i3', '8GB', '256GB'], 'i3-12100F · GTX 1650 · 8GB'],
      ['QK Computer', 'Gaming i7-13700KF / RTX 4070 / 32GB', 33.99, ['Core i7', '32GB', '1TB'], 'i7-13700KF · RTX 4070 · 32GB'],
      ['QK Computer', 'Gaming Ryzen 5 9600X / RTX 5060 Ti / 32GB', 29.99, ['Ryzen 5', '32GB', '1TB'], 'R5-9600X · RTX 5060 Ti · 32GB'],
    ] },
    { code: 'PDH', name: 'PC đồ họa', defs: PC_DEFS, prefix: 'PC đồ họa', war: 36, rows: [
      ['QK Computer', 'Render i7-14700 / RTX 4060 Ti / 32GB', 31.99, ['Core i7', '32GB', '1TB'], 'i7-14700 · RTX 4060 Ti · 32GB'],
      ['QK Computer', 'Render Ryzen 9 7950X / RTX 4080 / 64GB', 79.99, ['Ryzen 9', '64GB', '2TB'], 'R9-7950X · RTX 4080 · 64GB', 'ct'],
      ['QK Computer', 'Thiết kế 2D i5-13500 / RTX 3050 / 32GB', 22.99, ['Core i5', '32GB', '1TB'], 'i5-13500 · RTX 3050 · 32GB'],
      ['QK Computer', 'Dựng phim i9-14900 / RTX 4070 Ti / 64GB', 59.99, ['Core i9', '64GB', '2TB'], 'i9-14900 · RTX 4070 Ti · 64GB'],
      ['QK Computer', 'Kiến trúc Ryzen 7 7700 / RTX 4060 / 32GB', 26.99, ['Ryzen 7', '32GB', '1TB'], 'R7-7700 · RTX 4060 · 32GB'],
      ['QK Computer', 'Workstation Xeon W5-2455X / RTX A4000 / 64GB', 119.99, ['Xeon', '64GB', '2TB'], 'Xeon W5 · RTX A4000 · 64GB', 'ct'],
      ['QK Computer', 'Đồ họa Ryzen 9 9900X / RTX 5070 / 64GB', 52.99, ['Ryzen 9', '64GB', '2TB'], 'R9-9900X · RTX 5070 · 64GB'],
      ['QK Computer', 'CAD i7-14700K / RTX 4070 / 32GB', 36.99, ['Core i7', '32GB', '1TB'], 'i7-14700K · RTX 4070 · 32GB'],
    ] },
    { code: 'PMB', name: 'Máy bộ đồng bộ', defs: PC_DEFS, prefix: 'Máy bộ', war: 36, rows: [
      ['Dell', 'OptiPlex 3000 SFF', 12.99, ['Core i3', '8GB', '256GB'], 'i3-12100 · 8GB · 256GB SSD'],
      ['Dell', 'OptiPlex 7010 SFF', 17.49, ['Core i5', '16GB', '512GB'], 'i5-13500 · 16GB · 512GB SSD'],
      ['Dell', 'Vostro 3710 Tower', 14.99, ['Core i5', '8GB', '256GB'], 'i5-12400 · 8GB · 256GB SSD'],
      ['HP', 'ProDesk 400 G9 SFF', 13.99, ['Core i3', '8GB', '256GB'], 'i3-12100 · 8GB · 256GB SSD'],
      ['HP', 'EliteDesk 800 G9 SFF', 21.99, ['Core i7', '16GB', '512GB'], 'i7-12700 · 16GB · 512GB SSD'],
      ['HP', 'Pavilion TP01-4000', 15.49, ['Core i5', '16GB', '512GB'], 'i5-13400 · 16GB · 512GB SSD'],
      ['Lenovo', 'ThinkCentre M70s Gen 4', 14.49, ['Core i5', '8GB', '256GB'], 'i5-13400 · 8GB · 256GB SSD'],
      ['Lenovo', 'ThinkCentre neo 50s Gen 4', 12.49, ['Core i3', '8GB', '256GB'], 'i3-13100 · 8GB · 256GB SSD'],
      ['Lenovo', 'IdeaCentre 5 Gen 8', 16.99, ['Ryzen 5', '16GB', '512GB'], 'R5-5600G · 16GB · 512GB SSD'],
      ['ASUS', 'ExpertCenter D500SD', 13.49, ['Core i3', '8GB', '256GB'], 'i3-12100 · 8GB · 256GB SSD'],
      ['ASUS', 'Mini PC PN64-S5', 18.99, ['Core i5', '16GB', '512GB'], 'i5-13500H · 16GB · 512GB SSD'],
      ['MSI', 'Pro DP21 13M', 11.99, ['Core i3', '8GB', '256GB'], 'i3-13100 · 8GB · 256GB SSD'],
    ] },
  ] },
  { name: 'Linh kiện', theme: 'light', children: [
    { code: 'CPU', name: 'CPU', defs: [E('socket', 'Socket'), R('cores', 'Số nhân', 'nhân')], prefix: 'CPU', war: 36, rows: [
      ['Intel', 'Core i3-12100F', 2.19, ['LGA1700', 4], '4 nhân 8 luồng · 4.3GHz'],
      ['Intel', 'Core i5-12400F', 3.49, ['LGA1700', 6], '6 nhân 12 luồng · 4.4GHz'],
      ['Intel', 'Core i5-13400F', 4.99, ['LGA1700', 10], '10 nhân 16 luồng · 4.6GHz'],
      ['Intel', 'Core i5-14600K', 8.49, ['LGA1700', 14], '14 nhân 20 luồng · 5.3GHz'],
      ['Intel', 'Core i7-14700K', 11.99, ['LGA1700', 20], '20 nhân 28 luồng · 5.6GHz'],
      ['Intel', 'Core i9-14900K', 15.99, ['LGA1700', 24], '24 nhân 32 luồng · 6.0GHz'],
      ['Intel', 'Core Ultra 7 265K', 11.49, ['LGA1851', 20], '20 nhân 20 luồng · 5.5GHz'],
      ['AMD', 'Ryzen 5 5600', 2.69, ['AM4', 6], '6 nhân 12 luồng · 4.4GHz'],
      ['AMD', 'Ryzen 5 7600', 5.19, ['AM5', 6], '6 nhân 12 luồng · 5.1GHz'],
      ['AMD', 'Ryzen 7 7700', 7.39, ['AM5', 8], '8 nhân 16 luồng · 5.3GHz'],
      ['AMD', 'Ryzen 7 7800X3D', 11.29, ['AM5', 8], '8 nhân 16 luồng · 5.0GHz · 3D V-Cache'],
      ['AMD', 'Ryzen 9 9950X', 15.99, ['AM5', 16], '16 nhân 32 luồng · 5.7GHz'],
    ] },
    { code: 'MBO', name: 'Mainboard', defs: [E('socket', 'Socket'), E('form', 'Kích thước')], prefix: 'Mainboard', war: 36, rows: [
      ['ASUS', 'PRIME H610M-K D4', 1.79, ['LGA1700', 'mATX'], 'H610 · DDR4 · mATX'],
      ['ASUS', 'TUF GAMING B760M-PLUS WIFI D4', 4.19, ['LGA1700', 'mATX'], 'B760 · DDR4 · WiFi 6'],
      ['ASUS', 'ROG STRIX Z790-E GAMING WIFI', 11.99, ['LGA1700', 'ATX'], 'Z790 · DDR5 · WiFi 6E'],
      ['MSI', 'PRO B760M-P DDR4', 2.79, ['LGA1700', 'mATX'], 'B760 · DDR4 · mATX'],
      ['MSI', 'MAG B650 TOMAHAWK WIFI', 5.99, ['AM5', 'ATX'], 'B650 · DDR5 · WiFi 6'],
      ['MSI', 'MPG Z890 CARBON WIFI', 13.99, ['LGA1851', 'ATX'], 'Z890 · DDR5 · WiFi 7'],
      ['Gigabyte', 'B550M DS3H', 2.19, ['AM4', 'mATX'], 'B550 · DDR4 · mATX'],
      ['Gigabyte', 'B760M GAMING X AX DDR4', 3.99, ['LGA1700', 'mATX'], 'B760 · DDR4 · WiFi 6E'],
      ['Gigabyte', 'B650 AORUS ELITE AX', 5.79, ['AM5', 'ATX'], 'B650 · DDR5 · WiFi 6E'],
      ['ASRock', 'B450M-HDV R4.0', 1.59, ['AM4', 'mATX'], 'B450 · DDR4 · mATX'],
      ['ASRock', 'A620M-HDV/M.2+', 2.19, ['AM5', 'mATX'], 'A620 · DDR5 · mATX'],
      ['ASRock', 'X870E Taichi', 14.99, ['AM5', 'ATX'], 'X870E · DDR5 · WiFi 7', 'ct'],
    ] },
    { code: 'RAM', name: 'RAM', defs: [E('type', 'Loại'), E('capacity', 'Dung lượng')], prefix: 'RAM', war: 36, rows: [
      ['Kingston', 'Fury Beast 8GB DDR4 3200', 0.69, ['DDR4', '8GB'], '8GB · DDR4 · 3200MHz'],
      ['Kingston', 'Fury Beast 16GB DDR4 3200', 1.19, ['DDR4', '16GB'], '16GB · DDR4 · 3200MHz'],
      ['Kingston', 'Fury Beast 32GB (2x16GB) DDR5 5600', 2.59, ['DDR5', '32GB'], '32GB · DDR5 · 5600MHz'],
      ['Corsair', 'Vengeance LPX 16GB (2x8GB) DDR4 3200', 1.29, ['DDR4', '16GB'], '16GB · DDR4 · 3200MHz'],
      ['Corsair', 'Vengeance RGB 32GB (2x16GB) DDR5 6000', 3.39, ['DDR5', '32GB'], '32GB · DDR5 · 6000MHz'],
      ['Corsair', 'Dominator Platinum 64GB (2x32GB) DDR5 6400', 6.99, ['DDR5', '64GB'], '64GB · DDR5 · 6400MHz'],
      ['G.Skill', 'Ripjaws V 16GB (2x8GB) DDR4 3600', 1.39, ['DDR4', '16GB'], '16GB · DDR4 · 3600MHz'],
      ['G.Skill', 'Trident Z5 RGB 32GB (2x16GB) DDR5 6000', 3.69, ['DDR5', '32GB'], '32GB · DDR5 · 6000MHz'],
      ['TeamGroup', 'T-Force Delta RGB 16GB DDR5 6000', 1.89, ['DDR5', '16GB'], '16GB · DDR5 · 6000MHz'],
      ['Lexar', 'Thor 16GB DDR4 3200', 1.09, ['DDR4', '16GB'], '16GB · DDR4 · 3200MHz'],
      ['Crucial', 'Pro 32GB (2x16GB) DDR5 5600', 2.69, ['DDR5', '32GB'], '32GB · DDR5 · 5600MHz'],
      ['Samsung', 'SO-DIMM 16GB DDR4 3200 (laptop)', 1.29, ['DDR4', '16GB'], '16GB · DDR4 · SO-DIMM'],
    ] },
    { code: 'VGA', name: 'VGA', defs: [E('chipset', 'Chipset'), E('vram', 'VRAM')], prefix: 'Card màn hình', war: 36, rows: [
      ['ASUS', 'DUAL GeForce RTX 3050 6GB', 4.39, ['RTX 3050', '6GB'], 'RTX 3050 · 6GB GDDR6'],
      ['ASUS', 'DUAL GeForce RTX 4060 OC 8GB', 8.49, ['RTX 4060', '8GB'], 'RTX 4060 · 8GB GDDR6'],
      ['MSI', 'GeForce RTX 4060 Ti VENTUS 2X 8GB', 11.49, ['RTX 4060 Ti', '8GB'], 'RTX 4060 Ti · 8GB GDDR6'],
      ['MSI', 'GeForce RTX 4070 Super VENTUS 2X 12GB', 16.99, ['RTX 4070 Super', '12GB'], 'RTX 4070 Super · 12GB GDDR6X'],
      ['Gigabyte', 'GeForce RTX 5060 Ti WINDFORCE 16GB', 13.99, ['RTX 5060 Ti', '16GB'], 'RTX 5060 Ti · 16GB GDDR7'],
      ['Gigabyte', 'GeForce RTX 5070 GAMING OC 12GB', 18.99, ['RTX 5070', '12GB'], 'RTX 5070 · 12GB GDDR7'],
      ['ASUS', 'ROG STRIX RTX 4080 Super OC 16GB', 31.99, ['RTX 4080 Super', '16GB'], 'RTX 4080 Super · 16GB GDDR6X'],
      ['MSI', 'GeForce RTX 5090 SUPRIM 32GB', 79.99, ['RTX 5090', '32GB'], 'RTX 5090 · 32GB GDDR7', 'ct'],
      ['Sapphire', 'PULSE Radeon RX 7600 8GB', 6.29, ['RX 7600', '8GB'], 'RX 7600 · 8GB GDDR6'],
      ['Sapphire', 'PULSE Radeon RX 7800 XT 16GB', 12.99, ['RX 7800 XT', '16GB'], 'RX 7800 XT · 16GB GDDR6'],
      ['PowerColor', 'Hellhound Radeon RX 9070 XT 16GB', 18.49, ['RX 9070 XT', '16GB'], 'RX 9070 XT · 16GB GDDR6'],
      ['Zotac', 'GAMING GeForce GTX 1650 4GB', 3.49, ['GTX 1650', '4GB'], 'GTX 1650 · 4GB GDDR6'],
    ] },
    { code: 'SSD', name: 'SSD / HDD', defs: [E('type', 'Loại'), E('capacity', 'Dung lượng')], prefix: '', war: 36, rows: [
      ['Samsung', 'SSD 980 NVMe M.2 500GB', 1.19, ['SSD NVMe', '500GB'], 'M.2 NVMe · 500GB · 3100MB/s'],
      ['Samsung', 'SSD 990 Pro NVMe M.2 1TB', 3.99, ['SSD NVMe', '1TB'], 'M.2 NVMe Gen4 · 1TB · 7450MB/s'],
      ['Samsung', 'SSD 870 EVO SATA 500GB', 1.69, ['SSD SATA', '500GB'], '2.5" SATA · 500GB · 560MB/s'],
      ['Kingston', 'SSD NV3 NVMe M.2 1TB', 1.99, ['SSD NVMe', '1TB'], 'M.2 NVMe Gen4 · 1TB · 6000MB/s'],
      ['Kingston', 'SSD A400 SATA 480GB', 0.79, ['SSD SATA', '500GB'], '2.5" SATA · 480GB · 500MB/s'],
      ['WD', 'SSD Black SN850X NVMe 2TB', 4.99, ['SSD NVMe', '2TB'], 'M.2 NVMe Gen4 · 2TB · 7300MB/s'],
      ['WD', 'HDD Blue 1TB 7200rpm', 1.19, ['HDD', '1TB'], '3.5" SATA · 1TB · 7200rpm'],
      ['WD', 'HDD Blue 2TB 5400rpm', 1.69, ['HDD', '2TB'], '3.5" SATA · 2TB · 5400rpm'],
      ['Seagate', 'HDD Barracuda 4TB 5400rpm', 2.59, ['HDD', '4TB'], '3.5" SATA · 4TB · 5400rpm'],
      ['Seagate', 'HDD IronWolf 8TB NAS', 5.99, ['HDD', '8TB'], '3.5" SATA · 8TB · 7200rpm'],
      ['Crucial', 'SSD P3 Plus NVMe M.2 1TB', 2.09, ['SSD NVMe', '1TB'], 'M.2 NVMe Gen4 · 1TB · 5000MB/s'],
      ['Lexar', 'SSD NM620 NVMe M.2 512GB', 0.99, ['SSD NVMe', '500GB'], 'M.2 NVMe Gen3 · 512GB · 3300MB/s'],
    ] },
    { code: 'PSU', name: 'Nguồn', defs: [R('wattage', 'Công suất', 'W'), E('rating', 'Chuẩn 80 Plus')], prefix: 'Nguồn', war: 60, rows: [
      ['Corsair', 'CV550 550W', 1.09, [550, '80 Plus Bronze'], '550W · 80 Plus Bronze'],
      ['Corsair', 'RM750e 750W', 2.99, [750, '80 Plus Gold'], '750W · 80 Plus Gold · Full modular'],
      ['Corsair', 'RM1000x 1000W', 4.99, [1000, '80 Plus Gold'], '1000W · 80 Plus Gold · Full modular'],
      ['Cooler Master', 'MWE 600 Bronze V2', 1.19, [600, '80 Plus Bronze'], '600W · 80 Plus Bronze'],
      ['Cooler Master', 'MWE Gold 750 V2', 2.29, [750, '80 Plus Gold'], '750W · 80 Plus Gold'],
      ['MSI', 'MAG A650BN 650W', 1.39, [650, '80 Plus Bronze'], '650W · 80 Plus Bronze'],
      ['MSI', 'MPG A850G PCIE5 850W', 3.49, [850, '80 Plus Gold'], '850W · 80 Plus Gold · PCIe 5.0'],
      ['ASUS', 'TUF Gaming 750B 750W', 2.19, [750, '80 Plus Bronze'], '750W · 80 Plus Bronze'],
      ['Gigabyte', 'P750GM 750W', 2.39, [750, '80 Plus Gold'], '750W · 80 Plus Gold · Full modular'],
      ['Seasonic', 'Focus GX-850 850W', 4.19, [850, '80 Plus Gold'], '850W · 80 Plus Gold · Full modular'],
      ['Thermaltake', 'Smart 500W', 0.79, [500, '80 Plus White'], '500W · 80 Plus White'],
      ['Deepcool', 'PK550D 550W', 0.99, [550, '80 Plus Bronze'], '550W · 80 Plus Bronze'],
    ] },
    { code: 'CAS', name: 'Case', defs: [E('size', 'Kích thước'), E('color', 'Màu')], prefix: 'Case', war: 12, rows: [
      ['NZXT', 'H5 Flow', 2.29, ['ATX Mid Tower', 'Đen'], 'ATX · Mid Tower · Mặt lưới'],
      ['NZXT', 'H7 Flow RGB', 3.69, ['ATX Mid Tower', 'Trắng'], 'ATX · Mid Tower · 3 fan RGB'],
      ['Lian Li', 'Lancool 216', 3.19, ['ATX Mid Tower', 'Đen'], 'ATX · Mid Tower · 2 fan 160mm'],
      ['Lian Li', 'O11 Dynamic EVO', 4.59, ['ATX Mid Tower', 'Trắng'], 'ATX · Mid Tower · Kính cường lực'],
      ['Corsair', '4000D Airflow', 2.79, ['ATX Mid Tower', 'Đen'], 'ATX · Mid Tower · Airflow'],
      ['Cooler Master', 'MasterBox MB511', 1.49, ['ATX Mid Tower', 'Đen'], 'ATX · Mid Tower · 3 fan'],
      ['Cooler Master', 'NR200P', 2.89, ['Mini-ITX', 'Trắng'], 'Mini-ITX · SFF'],
      ['Deepcool', 'CH360', 2.49, ['mATX', 'Đen'], 'mATX · Mid Tower · Mặt lưới'],
      ['Deepcool', 'CC560 V2', 1.29, ['ATX Mid Tower', 'Đen'], 'ATX · Mid Tower · 4 fan'],
      ['Xigmatek', 'Gaming X Arctic', 0.99, ['ATX Mid Tower', 'Trắng'], 'ATX · Mid Tower · 3 fan'],
      ['Thermaltake', 'Versa H18', 0.89, ['mATX', 'Đen'], 'mATX · Mini Tower'],
      ['Jonsbo', 'D31 Mesh Screen', 2.59, ['mATX', 'Đen'], 'mATX · Mini Tower · Màn hình phụ'],
    ] },
    { code: 'TNH', name: 'Tản nhiệt', defs: [E('type', 'Loại tản'), E('socket', 'Socket hỗ trợ')], prefix: 'Tản nhiệt', war: 24, rows: [
      ['Deepcool', 'AK400', 0.79, ['Tản khí', 'Intel / AMD'], 'Tản khí · 1 fan 120mm · 220W'],
      ['Deepcool', 'AK620', 1.49, ['Tản khí', 'Intel / AMD'], 'Tản khí · 2 fan 120mm · 260W'],
      ['Deepcool', 'LS520 SE', 1.79, ['AIO 240mm', 'Intel / AMD'], 'AIO 240mm · LED'],
      ['Cooler Master', 'Hyper 212 Black', 0.69, ['Tản khí', 'Intel / AMD'], 'Tản khí · 1 fan 120mm'],
      ['Cooler Master', 'MasterLiquid 360L Core', 2.79, ['AIO 360mm', 'Intel / AMD'], 'AIO 360mm · ARGB'],
      ['Thermalright', 'Peerless Assassin 120 SE', 0.99, ['Tản khí', 'Intel / AMD'], 'Tản khí · 2 tháp · 6 ống đồng'],
      ['Noctua', 'NH-D15 chromax.black', 3.99, ['Tản khí', 'Intel / AMD'], 'Tản khí · 2 fan 140mm · 250W'],
      ['Corsair', 'iCUE H100i Elite Capellix XT', 3.99, ['AIO 240mm', 'Intel / AMD'], 'AIO 240mm · RGB'],
      ['Corsair', 'iCUE H150i Elite LCD XT', 7.49, ['AIO 360mm', 'Intel / AMD'], 'AIO 360mm · Màn hình LCD'],
      ['NZXT', 'Kraken 360', 5.99, ['AIO 360mm', 'Intel / AMD'], 'AIO 360mm · Màn hình 2.36"'],
      ['ID-Cooling', 'SE-214-XT', 0.49, ['Tản khí', 'Intel / AMD'], 'Tản khí · 1 fan 120mm'],
      ['Arctic', 'Liquid Freezer III 360', 3.19, ['AIO 360mm', 'Intel / AMD'], 'AIO 360mm · VRM fan'],
    ] },
  ] },
  { code: 'MON', name: 'Màn hình', theme: 'light', defs: [R('size', 'Kích thước', 'inch'), E('panel', 'Tấm nền'), R('refresh', 'Tần số quét', 'Hz')], prefix: 'Màn hình', war: 36, rows: [
    ['LG', '24MR400-B 24" IPS 100Hz', 2.69, [23.8, 'IPS', 100], '24" · FHD · IPS · 100Hz'],
    ['LG', '27GS60F-B 27" IPS 180Hz', 4.59, [27, 'IPS', 180], '27" · FHD · IPS · 180Hz'],
    ['LG', 'UltraGear 27GR95QE OLED 240Hz', 17.99, [27, 'OLED', 240], '27" · QHD · OLED · 240Hz'],
    ['Samsung', 'Odyssey G5 G50D 27" 180Hz', 5.99, [27, 'IPS', 180], '27" · QHD · IPS · 180Hz'],
    ['Samsung', 'Odyssey G7 G70D 32" 4K 144Hz', 14.99, [32, 'IPS', 144], '32" · 4K · IPS · 144Hz'],
    ['Samsung', 'ViewFinity S6 S27C610', 5.29, [27, 'IPS', 75], '27" · QHD · IPS · 75Hz'],
    ['Dell', 'P2425H 24" IPS 100Hz', 3.29, [23.8, 'IPS', 100], '24" · FHD · IPS · 100Hz'],
    ['Dell', 'UltraSharp U2724D 27" QHD', 10.99, [27, 'IPS', 120], '27" · QHD · IPS Black · 120Hz'],
    ['Dell', 'Alienware AW2725DF OLED 360Hz', 21.99, [27, 'OLED', 360], '27" · QHD · QD-OLED · 360Hz'],
    ['ASUS', 'VY249HGE 24" IPS 144Hz', 2.99, [23.8, 'IPS', 144], '24" · FHD · IPS · 144Hz'],
    ['ASUS', 'TUF Gaming VG27AQ 27" 165Hz', 6.49, [27, 'IPS', 165], '27" · QHD · IPS · 165Hz'],
    ['ASUS', 'ProArt PA279CRV 27" 4K', 12.99, [27, 'IPS', 60], '27" · 4K · IPS · 100% sRGB'],
    ['ASUS', 'ROG Swift PG27AQDM OLED 240Hz', 22.99, [27, 'OLED', 240], '27" · QHD · OLED · 240Hz'],
    ['MSI', 'MAG 274QF X24 27" Rapid IPS 240Hz', 6.99, [27, 'IPS', 240], '27" · QHD · Rapid IPS · 240Hz'],
    ['MSI', 'G244F E2 24" IPS 180Hz', 2.99, [23.8, 'IPS', 180], '24" · FHD · IPS · 180Hz'],
    ['Acer', 'Nitro VG240Y S3 24" 180Hz', 2.69, [23.8, 'IPS', 180], '24" · FHD · IPS · 180Hz'],
    ['Acer', 'Predator XB273U 27" QHD 170Hz', 9.49, [27, 'IPS', 170], '27" · QHD · IPS · 170Hz'],
    ['Gigabyte', 'M27Q X 27" QHD 240Hz', 7.99, [27, 'IPS', 240], '27" · QHD · IPS · 240Hz'],
    ['Philips', '271V8 27" IPS 75Hz', 2.69, [27, 'IPS', 75], '27" · FHD · IPS · 75Hz'],
    ['ViewSonic', 'VA2432-H 24" IPS 100Hz', 2.29, [23.8, 'IPS', 100], '24" · FHD · IPS · 100Hz'],
    ['AOC', 'CU34G2X 34" Ultrawide 144Hz', 8.99, [34, 'VA', 144], '34" · UWQHD · VA · 144Hz'],
    ['Xiaomi', 'Mi Monitor A27Qi 27" QHD', 4.79, [27, 'IPS', 75], '27" · QHD · IPS · 75Hz'],
  ] },
  { name: 'Gear', theme: 'accent', children: [
    { code: 'MOU', name: 'Chuột', defs: [E('connection', 'Kết nối'), R('dpi', 'DPI', 'DPI')], prefix: 'Chuột', war: 12, rows: [
      ['Logitech', 'G102 Lightsync', 0.39, ['Có dây', 8000], 'Có dây · 8000 DPI · RGB'],
      ['Logitech', 'G304 Lightspeed', 0.69, ['Không dây', 12000], 'Wireless 2.4GHz · 12000 DPI'],
      ['Logitech', 'G Pro X Superlight 2', 3.49, ['Không dây', 32000], 'Wireless · 32000 DPI · 60g'],
      ['Logitech', 'MX Master 3S', 2.29, ['Bluetooth', 8000], 'Bluetooth · 8000 DPI · Yên tĩnh'],
      ['Razer', 'DeathAdder V3 Pro', 3.99, ['Không dây', 30000], 'Wireless · 30000 DPI · 63g'],
      ['Razer', 'Viper V3 HyperSpeed', 1.79, ['Không dây', 30000], 'Wireless · 30000 DPI'],
      ['SteelSeries', 'Aerox 3 Wireless', 1.69, ['Không dây', 18000], 'Wireless · 18000 DPI · 68g'],
      ['Corsair', 'Harpoon RGB Wireless', 0.89, ['Không dây', 10000], 'Wireless · 10000 DPI'],
      ['Dareu', 'EM908 RGB', 0.29, ['Có dây', 6400], 'Có dây · 6400 DPI'],
      ['Fuhlen', 'G90 Pro', 0.25, ['Có dây', 7200], 'Có dây · 7200 DPI'],
      ['Rapoo', 'M650 Silent', 0.35, ['Bluetooth', 1300], 'Bluetooth · 1300 DPI · Yên tĩnh'],
      ['Pulsar', 'X2 Mini', 2.19, ['Không dây', 26000], 'Wireless · 26000 DPI · 52g'],
    ] },
    { code: 'KEY', name: 'Bàn phím', defs: [E('switch', 'Loại phím'), E('layout', 'Layout')], prefix: 'Bàn phím', war: 12, rows: [
      ['Akko', '3068B Plus', 1.59, ['Cơ', '65%'], 'Cơ · Bluetooth/2.4GHz · Hot-swap'],
      ['Akko', '5075B Plus', 2.09, ['Cơ', '75%'], 'Cơ · 3 mode · Hot-swap'],
      ['Keychron', 'K2 Pro', 2.69, ['Cơ', '75%'], 'Cơ · Bluetooth · Hot-swap'],
      ['Keychron', 'Q1 Max', 4.99, ['Cơ', '75%'], 'Cơ · Nhôm CNC · 2.4GHz'],
      ['Logitech', 'G512 GX Blue', 2.19, ['Cơ', 'Full-size'], 'Cơ · Có dây · RGB'],
      ['Logitech', 'K380 Multi-Device', 0.79, ['Membrane', '65%'], 'Membrane · Bluetooth'],
      ['Razer', 'BlackWidow V4 X', 3.29, ['Cơ', 'Full-size'], 'Cơ · Green Switch · RGB'],
      ['Razer', 'Huntsman Mini', 2.99, ['Cơ', '60%'], 'Optical · Có dây · 60%'],
      ['Corsair', 'K70 RGB TKL', 3.19, ['Cơ', 'TKL'], 'Cơ · Có dây · RGB'],
      ['Dareu', 'EK87 TKL', 0.59, ['Cơ', 'TKL'], 'Cơ · Có dây · Blue switch'],
      ['E-Dra', 'EK387 Pro TKL', 0.79, ['Cơ', 'TKL'], 'Cơ · Có dây · Hot-swap'],
      ['ASUS', 'ROG Falchion RX Low Profile', 3.89, ['Cơ', '65%'], 'Cơ · Low profile · 2.4GHz'],
    ] },
    { code: 'HDP', name: 'Tai nghe', defs: [E('connection', 'Kết nối'), E('type', 'Kiểu')], prefix: 'Tai nghe', war: 12, rows: [
      ['Logitech', 'G335', 1.29, ['Có dây', 'Chụp tai'], 'Có dây · 3.5mm · 240g'],
      ['Logitech', 'G Pro X 2 Lightspeed', 5.49, ['Không dây', 'Chụp tai'], 'Wireless · Driver Graphene 50mm'],
      ['Razer', 'BlackShark V2 X', 1.19, ['Có dây', 'Chụp tai'], 'Có dây · 7.1 · 240g'],
      ['Razer', 'Kraken V4 X', 1.49, ['Có dây', 'Chụp tai'], 'Có dây · USB · RGB'],
      ['HyperX', 'Cloud II Wireless', 3.29, ['Không dây', 'Chụp tai'], 'Wireless · 7.1 · 30 giờ'],
      ['HyperX', 'Cloud Stinger 2', 1.29, ['Có dây', 'Chụp tai'], 'Có dây · 3.5mm'],
      ['SteelSeries', 'Arctis Nova 5', 3.99, ['Không dây', 'Chụp tai'], 'Wireless · Pin 60 giờ'],
      ['Sony', 'WH-1000XM5', 7.49, ['Bluetooth', 'Chụp tai'], 'Bluetooth · Chống ồn · 30 giờ'],
      ['Sony', 'WF-1000XM5', 6.29, ['Bluetooth', 'Nhét tai'], 'True Wireless · Chống ồn'],
      ['Apple', 'AirPods Pro 2 USB-C', 5.99, ['Bluetooth', 'Nhét tai'], 'True Wireless · Chống ồn · USB-C'],
      ['JBL', 'Tune 520BT', 0.99, ['Bluetooth', 'Chụp tai'], 'Bluetooth · 57 giờ'],
    ] },
    { code: 'PAD', name: 'Lót chuột', defs: [E('size', 'Kích thước')], prefix: 'Lót chuột', war: 3, rows: [
      ['Logitech', 'G240 Cloth', 0.29, ['Nhỏ'], '340 x 280mm · Vải'],
      ['Logitech', 'G640 Cloth', 0.59, ['Lớn'], '460 x 400mm · Vải'],
      ['Razer', 'Gigantus V2 Large', 0.69, ['Lớn'], '450 x 400mm · Vải'],
      ['Razer', 'Strider Hybrid', 0.99, ['Lớn'], '500 x 400mm · Hybrid'],
      ['SteelSeries', 'QcK Heavy XXL', 0.89, ['Rất lớn'], '900 x 400mm · Vải dày'],
      ['Corsair', 'MM300 Pro Extended', 0.79, ['Rất lớn'], '930 x 300mm · Vải'],
      ['Dareu', 'ESP102 Speed', 0.19, ['Vừa'], '350 x 250mm · Vải'],
      ['Glorious', 'Elements Air', 0.69, ['Vừa'], '400 x 450mm · Cloth'],
      ['Artisan', 'Hayate Otsu Soft', 1.19, ['Vừa'], '490 x 420mm · Vải Nhật'],
    ] },
    { code: 'CAM', name: 'Webcam', defs: [E('resolution', 'Độ phân giải')], prefix: 'Webcam', war: 12, rows: [
      ['Logitech', 'C270 HD', 0.49, ['720p'], '720p · 30fps · Mic đơn'],
      ['Logitech', 'C920 Pro HD', 1.79, ['1080p'], '1080p · 30fps · Mic stereo'],
      ['Logitech', 'C922 Pro Stream', 2.19, ['1080p'], '1080p · 60fps · Stream'],
      ['Logitech', 'Brio 4K', 4.29, ['4K'], '4K · HDR · Windows Hello'],
      ['Razer', 'Kiyo Pro', 3.99, ['1080p'], '1080p · HDR · Cảm biến lớn'],
      ['Razer', 'Kiyo X', 1.49, ['1080p'], '1080p · 30fps · Autofocus'],
      ['Elgato', 'Facecam MK.2', 5.49, ['1080p'], '1080p · 60fps · HDR'],
      ['Insta360', 'Link 2', 4.99, ['4K'], '4K · AI Tracking'],
      ['Rapoo', 'C260', 0.39, ['1080p'], '1080p · Mic · Plug & play'],
      ['Ezviz', 'C1E', 0.35, ['1080p'], '1080p · Wi-Fi'],
    ] },
    { code: 'SPK', name: 'Loa', defs: [E('connection', 'Kết nối'), E('type', 'Kiểu')], prefix: 'Loa', war: 12, rows: [
      ['Logitech', 'Z150', 0.39, ['Có dây', '2.0'], '2.0 · 6W · 3.5mm'],
      ['Logitech', 'Z313', 0.99, ['Có dây', '2.1'], '2.1 · 25W · Subwoofer'],
      ['Logitech', 'Z623', 3.29, ['Có dây', '2.1'], '2.1 · 200W · THX'],
      ['Edifier', 'R1280DB', 2.49, ['Bluetooth', '2.0'], '2.0 · 42W · Bluetooth 5.0'],
      ['Edifier', 'G2000', 1.59, ['Bluetooth', '2.0'], '2.0 · 32W · Gaming'],
      ['Edifier', 'MR4', 3.29, ['Có dây', '2.0'], '2.0 · Loa kiểm âm'],
      ['JBL', 'Flip 6', 2.69, ['Bluetooth', 'Di động'], 'Bluetooth · IP67 · 12 giờ'],
      ['JBL', 'Charge 5', 3.99, ['Bluetooth', 'Di động'], 'Bluetooth · IP67 · 20 giờ'],
      ['Sony', 'SRS-XB100', 1.09, ['Bluetooth', 'Di động'], 'Bluetooth · IP67 · 16 giờ'],
      ['Marshall', 'Emberton III', 4.19, ['Bluetooth', 'Di động'], 'Bluetooth · IP67 · 32 giờ'],
    ] },
  ] },
  { name: 'Phụ kiện & mạng', theme: 'light', children: [
    { code: 'CBL', name: 'Cáp', defs: [E('type', 'Loại cáp')], prefix: 'Cáp', war: 6, rows: [
      ['Ugreen', 'HDMI 2.0 4K 1.5m', 0.09, ['HDMI']],
      ['Ugreen', 'HDMI 2.1 8K 2m', 0.29, ['HDMI']],
      ['Baseus', 'DisplayPort 1.4 8K 2m', 0.25, ['DisplayPort']],
      ['Ugreen', 'USB-C to USB-C 100W 1m', 0.19, ['USB-C']],
      ['Anker', 'PowerLine III USB-C 140W 1.8m', 0.39, ['USB-C']],
      ['Baseus', 'Cat6 LAN dẹt 10m', 0.15, ['LAN']],
      ['Ugreen', 'LAN Cat7 5m', 0.14, ['LAN']],
      ['Apple', 'USB-C to Lightning 1m', 0.49, ['Lightning']],
      ['Ugreen', 'VGA to HDMI converter', 0.19, ['Chuyển đổi']],
      ['Ugreen', 'USB-C to HDMI 4K 1.5m', 0.22, ['Chuyển đổi']],
    ] },
    { code: 'HUB', name: 'Hub', defs: [R('ports', 'Số cổng', 'cổng')], prefix: 'Hub', war: 12, rows: [
      ['Ugreen', 'Hub USB 3.0 4 cổng', 0.19, [4], '4 cổng USB 3.0'],
      ['Ugreen', 'Hub USB-C 5 trong 1', 0.59, [5], 'HDMI · USB 3.0 · PD 100W'],
      ['Anker', '332 USB-C Hub 5-in-1', 0.79, [5], 'HDMI 4K · USB-A · PD'],
      ['Anker', '555 USB-C Hub 8-in-1', 1.89, [8], 'HDMI · LAN · SD · PD 100W'],
      ['Baseus', 'Hub USB-C 6 trong 1', 0.69, [6], 'HDMI · USB 3.0 · SD'],
      ['Ugreen', 'Hub USB-C 9 trong 1 Dual HDMI', 1.59, [9], '2 HDMI · LAN · SD'],
      ['Orico', 'Hub USB 3.0 7 cổng có nguồn', 0.49, [7], '7 cổng · Nguồn ngoài'],
      ['Belkin', 'Connect USB-C 6-in-1', 2.19, [6], 'HDMI · USB-A · PD'],
      ['Satechi', 'Slim Multi-Port Adapter', 1.99, [6], 'HDMI · USB · SD'],
    ] },
    { code: 'RTR', name: 'Router', defs: [E('standard', 'Chuẩn Wi-Fi'), E('band', 'Băng tần')], prefix: 'Router', war: 24, rows: [
      ['TP-Link', 'Archer C54 AC1200', 0.49, ['Wi-Fi 5', 'Hai băng tần'], 'AC1200 · 4 anten'],
      ['TP-Link', 'Archer AX23 AX1800', 0.99, ['Wi-Fi 6', 'Hai băng tần'], 'AX1800 · 4 anten'],
      ['TP-Link', 'Archer AX55 AX3000', 1.59, ['Wi-Fi 6', 'Hai băng tần'], 'AX3000 · Gigabit'],
      ['TP-Link', 'Archer BE400 BE6500', 2.99, ['Wi-Fi 7', 'Hai băng tần'], 'BE6500 · 2.5G'],
      ['TP-Link', 'Deco XE75 (2 pack)', 4.49, ['Wi-Fi 6E', 'Ba băng tần'], 'AXE5400 · Mesh'],
      ['ASUS', 'RT-AX53U AX1800', 1.09, ['Wi-Fi 6', 'Hai băng tần'], 'AX1800 · USB'],
      ['ASUS', 'RT-AX86U Pro', 5.49, ['Wi-Fi 6', 'Hai băng tần'], 'AX5700 · 2.5G · Gaming'],
      ['ASUS', 'ZenWiFi XT8 (2 pack)', 8.99, ['Wi-Fi 6', 'Ba băng tần'], 'AX6600 · Mesh'],
      ['Tenda', 'AC6 AC1200', 0.39, ['Wi-Fi 5', 'Hai băng tần'], 'AC1200 · 4 anten'],
      ['Mercusys', 'MR60X AX1500', 0.65, ['Wi-Fi 6', 'Hai băng tần'], 'AX1500 · 4 anten'],
      ['Xiaomi', 'Router AX3000T', 0.89, ['Wi-Fi 6', 'Hai băng tần'], 'AX3000 · Mesh'],
    ] },
    { code: 'USB', name: 'USB', defs: [R('capacity', 'Dung lượng', 'GB'), E('interface', 'Chuẩn')], prefix: 'USB', war: 24, rows: [
      ['Kingston', 'DataTraveler Exodia 32GB', 0.12, [32, 'USB 3.2'], '32GB · USB 3.2 Gen 1'],
      ['Kingston', 'DataTraveler Exodia 64GB', 0.17, [64, 'USB 3.2'], '64GB · USB 3.2 Gen 1'],
      ['Kingston', 'DataTraveler Max 256GB', 0.79, [256, 'USB 3.2'], '256GB · USB 3.2 Gen 2'],
      ['SanDisk', 'Ultra Flair 64GB', 0.19, [64, 'USB 3.2'], '64GB · USB 3.0 · 150MB/s'],
      ['SanDisk', 'Extreme Go 128GB', 0.39, [128, 'USB 3.2'], '128GB · USB 3.2 · 400MB/s'],
      ['SanDisk', 'Ultra Dual Drive Go 256GB', 0.69, [256, 'USB-C'], '256GB · USB-A + USB-C'],
      ['Samsung', 'BAR Plus 128GB', 0.45, [128, 'USB 3.2'], '128GB · USB 3.1 · 400MB/s'],
      ['Samsung', 'FIT Plus 256GB', 0.69, [256, 'USB 3.2'], '256GB · USB 3.1 · Nhỏ gọn'],
      ['Lexar', 'JumpDrive S75 128GB', 0.35, [128, 'USB 3.2'], '128GB · USB 3.2 · 150MB/s'],
      ['Apacer', 'AH25B 32GB', 0.11, [32, 'USB 3.2'], '32GB · USB 3.1'],
    ] },
  ] },
]

// ---------- expansion ----------
const categories = []
const leaves = []
let order = 0
for (const top of tree) {
  order += 1
  categories.push({ name: top.name, order, theme: top.theme ?? 'light', filterDefinitions: top.defs ?? [] })
  if (top.children) {
    top.children.forEach((c, i) => {
      categories.push({ name: c.name, parent: top.name, order: i + 1, theme: c.theme ?? top.theme ?? 'light', filterDefinitions: c.defs })
      leaves.push({ ...c, catName: c.name })
    })
  } else {
    leaves.push({ ...top, catName: top.name })
  }
}

const round10k = (m) => Math.round(m * 100) * 10000
const products = []
let g = 0
for (const leaf of leaves) {
  leaf.rows.forEach((row, i) => {
    g += 1
    const [brand, model, mil, vals, short, flagStr = ''] = row
    const flags = new Set(flagStr.split(' ').filter(Boolean))
    const attrs = leaf.defs.map((d, k) =>
      d.kind === 'range'
        ? { key: d.key, value: `${vals[k]} ${d.unit}`, numValue: Number(vals[k]) }
        : { key: d.key, value: String(vals[k]) },
    )
    const price = flags.has('ct') ? null : round10k(mil)
    const prebuilt = ['pc10', 'pc15', 'pc20', 'pc30'].find((f) => flags.has(f))
    const sku = `${leaf.code}-${String(i + 1).padStart(3, '0')}`
    const name = [leaf.prefix, brand === 'QK Computer' ? '' : brand, model].filter(Boolean).join(' ')
    const shortSpecs = short ?? attrs.map((a) => a.value).join(' · ')
    let stockQty = ((g * 7) % 31) + 4
    let allowPreorder = false
    if (g % 23 === 6) stockQty = 0
    else if (g % 19 === 4) { stockQty = 0; allowPreorder = true }
    else if (g % 17 === 5) stockQty = 1 + (g % 3)
    const badges = []
    if (g % 11 === 2) badges.push('hot')
    if (g % 13 === 3) badges.push('new')
    const rec = {
      sku,
      name,
      category: leaf.catName,
      brand,
      price,
      contactForPrice: price === null,
      shortSpecs,
      attrs,
      specTable: [
        { label: 'Hãng', value: brand },
        ...leaf.defs.map((d, k) => ({ label: d.label, value: attrs[k].value })),
        { label: 'Cấu hình chính', value: shortSpecs },
        { label: 'Bảo hành', value: `${leaf.war} tháng` },
      ].slice(0, 8),
      warrantyMonths: leaf.war,
      stockQty,
      allowPreorder,
      badges,
      isPrebuiltPc: Boolean(prebuilt),
      imageUrls: [],
    }
    if (price !== null && g % 6 === 1) rec.compareAtPrice = Math.round((price * 1.1) / 10000) * 10000
    if (prebuilt) rec.priceTier = Number(prebuilt.slice(2))
    products.push(rec)
  })
}

const bad = leaves.filter((l) => l.rows.length < 8).map((l) => l.name)
if (bad.length) throw new Error(`Leaf with <8 products: ${bad.join(', ')}`)
void stripVi
writeFileSync(new URL('./products.sample.json', import.meta.url), JSON.stringify({ categories, products }, null, 1) + '\n')
console.log(`categories=${categories.length} products=${products.length}`)
