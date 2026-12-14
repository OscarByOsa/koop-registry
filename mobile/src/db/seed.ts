/* eslint-disable */
// GENERATED FILE — do not edit by hand.
// Source: koop-site-main/js/data.js (the website is the source of truth).
// Regenerate: node scripts/generate-seed.mjs

import type { SeedData, SiteResource } from './site-types'

/** Website CONFIG, minus DOM-only fields. */
export const SITE_CONFIG = {
  siteTitle: "Кооператив",
  storageKey: "koop_site_v7",
  legacyKeys: ["koop_editor_v6"],
  dataVersion: 7,
  iconDir: "assets/ittems/textures/item/",
  sealPath: "assets/ittems/textures/svgs/pechat.svg",
  currency: "гайка"
} as const

/** Rarity sections, in price-list order. */
export const TIERS = [
  { id: "junk", name: "Хлам", order: 1, color: "#8b96a3", hint: "Самый ходовой мусор: 1–10 гаек за штуку." },
  { id: "common", name: "Распространённые", order: 2, color: "#6fb36b", hint: "Основная масса добычи с лута и разбора." },
  { id: "uncommon", name: "Средне-редкие", order: 3, color: "#4f9fd4", hint: "Оружейные и броневые заготовки среднего уровня." },
  { id: "rare", name: "Редкие", order: 4, color: "#9b6cd8", hint: "Ключевые детали оружия и брони." },
  { id: "legendary", name: "Крайне редкие", order: 5, color: "#d4a017", hint: "Штучный товар, опт — отдельно." },
  { id: "vanilla", name: "Ванилла", order: 6, color: "#57a15d", hint: "Базовые руды и порох." },
  { id: "other", name: "Без редкости", order: 7, color: "#6f7681", hint: "Позиции прайса, для которых редкость не указана." },
] as const

/** Functional resource types. */
export const CATS = {"ammo":"Боеприпасы","armor":"Броня","auto":"Автозапчасти","electro":"Электроника","junk":"Бытовой хлам","tech":"Техника","tools":"Инструменты","vanilla":"Ванилла","weapon":"Оружие"} as const

/** Flat price list exactly as the site ships it. */
export const CATALOG: SiteResource[] = [
  { id: "moneta_sssr", name: "Стёртая монета", price: 2, tier: "junk", cat: "junk" },
  { id: "pulya_expansiv", name: "Деформированная пуля", price: 2, tier: "junk", cat: "ammo" },
  { id: "izolyat_keram", name: "Керамический изолятор", price: 3, tier: "junk", cat: "junk" },
  { id: "pulya_serdtsevin", name: "Стальной сердечник пули", price: 4, tier: "junk", cat: "ammo" },
  { id: "svinets_kartech", name: "Картечь", price: 5, tier: "junk", cat: "ammo" },
  { id: "zamok_navesnoy", name: "Замок", price: 6, tier: "junk", cat: "junk" },
  { id: "shnur_parakord", name: "Моток паракорда", price: 8, tier: "junk", cat: "armor" },
  { id: "mednaya_obmotka", name: "Медная обмотка", price: 9, tier: "junk", cat: "electro" },
  { id: "splav_svinets", name: "Слиток грязного свинца", price: 10, tier: "junk", cat: "ammo" },
  { id: "plashka_pamyat", name: "Планка ОЗУ", price: 0, tier: "junk", cat: "electro", priceLabel: "—", note: "Цена в прайсе не указана" },
  { id: "gazeta_soviet", name: "Обрывок газеты", price: 3, tier: "common", cat: "junk" },
  { id: "korobka_patrony", name: "Картонные пачки", price: 3, tier: "common", cat: "ammo" },
  { id: "rascheska_plast", name: "Сломанная расчёска", price: 3, tier: "common", cat: "junk" },
  { id: "shlak_metall", name: "Металлический шлак", price: 5, tier: "common", cat: "junk" },
  { id: "banka_konservy", name: "Консервные банки", price: 1, tier: "common", cat: "junk" },
  { id: "gvozd_gnuty", name: "Гнутый гвоздь", price: 1, tier: "common", cat: "junk" },
  { id: "zerkalo_oskolok", name: "Осколок зеркала", price: 3, tier: "common", cat: "junk" },
  { id: "ochi_broken", name: "Треснувшие очки", price: 1, tier: "common", cat: "junk" },
  { id: "ampula_steklo", name: "Пустая ампула", price: 3, tier: "common", cat: "junk" },
  { id: "tkanevaya_vetosh", name: "Промасленная ветошь", price: 7, tier: "common", cat: "junk" },
  { id: "klyuch_rzhavy", name: "Ржавый ключ", price: 2, tier: "common", cat: "junk" },
  { id: "zhest_list", name: "Листы жести", price: 5, tier: "common", cat: "junk" },
  { id: "pizh_voylok", name: "Войлочный пыж", price: 3, tier: "common", cat: "ammo" },
  { id: "bolt_gaika", name: "Набор гаек с болтами", price: 4, tier: "common", cat: "junk", priceLabel: "3–4" },
  { id: "batareyka_kron", name: "Севшая батарейка", price: 5, tier: "common", cat: "electro" },
  { id: "akkum_vzdut", name: "Раздутый аккумулятор", price: 6, tier: "common", cat: "electro" },
  { id: "displej_nokia", name: "Разбитый дисплей", price: 2, tier: "common", cat: "electro" },
  { id: "zaklepka_stal", name: "Стальная заклёпка", price: 4, tier: "common", cat: "armor" },
  { id: "podshipnik_rzhavy", name: "Ржавый подшипник", price: 3, tier: "common", cat: "electro" },
  { id: "armatura_kusok", name: "Арматура", price: 15, tier: "common", cat: "junk" },
  { id: "britva_opas", name: "Опасная бритва", price: 2, tier: "common", cat: "junk" },
  { id: "nitki_nylon", name: "Нейлоновые нитки", price: 10, tier: "common", cat: "armor" },
  { id: "gilza_pistolet", name: "Гильзы пистолетные", price: 2, tier: "common", cat: "ammo" },
  { id: "gilza_vintovka", name: "Гильзы винтовочные", price: 2, tier: "common", cat: "ammo" },
  { id: "gilza_drobovik", name: "Гильзы ружейные", price: 2, tier: "common", cat: "ammo" },
  { id: "gilza_sniper", name: "Гильзы снайперские", price: 2, tier: "common", cat: "ammo" },
  { id: "provodka_zhgut", name: "Жгут проводов", price: 2, tier: "common", cat: "electro" },
  { id: "kondensator", name: "Конденсатор", price: 6, tier: "common", cat: "electro" },
  { id: "diod_most", name: "Диодный мост", price: 7, tier: "common", cat: "electro" },
  { id: "dinamik_maly", name: "Маленький динамик", price: 4, tier: "common", cat: "electro", priceLabel: "3–4" },
  { id: "izolenta_sinyaya", name: "Моток изоленты", price: 5, tier: "common", cat: "junk" },
  { id: "drob_svinets", name: "Мешочек с дробью", price: 3, tier: "common", cat: "ammo" },
  { id: "kapsul_vosh", name: "Капсюль", price: 2, tier: "common", cat: "ammo" },
  { id: "pulya_obolochka", name: "Оболочечная пуля", price: 5, tier: "common", cat: "ammo" },
  { id: "magazin_korpus", name: "Корпус магазина", price: 10, tier: "common", cat: "weapon" },
  { id: "magnit_ferrit", name: "Ферритовый магнит", price: 1, tier: "common", cat: "electro" },
  { id: "radiator_alyum", name: "Радиатор алюминиевый", price: 12, tier: "common", cat: "electro" },
  { id: "radiolampa", name: "Радиолампа", price: 2, tier: "common", cat: "electro" },
  { id: "provod_katushka", name: "Катушка провода", price: 3, tier: "common", cat: "electro" },
  { id: "shesternya_stal", name: "Стальная шестерня", price: 10, tier: "common", cat: "electro", note: "Опт от 10 шт.: скидка 10–15%" },
  { id: "priklad_derevo", name: "Деревянный приклад", price: 15, tier: "common", cat: "weapon" },
  { id: "trubka_med", name: "Медная трубка", price: 10, tier: "common", cat: "electro" },
  { id: "plata_tv", name: "Плата телевизора", price: 3, tier: "common", cat: "electro" },
  { id: "poroh_banka", name: "Банка с порохом", price: 2, tier: "common", cat: "ammo" },
  { id: "motorchik", name: "Моторчик", price: 15, tier: "common", cat: "electro" },
  { id: "plashka_mikro", name: "Микросхема", price: 4, tier: "common", cat: "electro" },
  { id: "probka_rezina", name: "Резиновая пробка", price: 3, tier: "common", cat: "junk" },
  { id: "bint_gryazny", name: "Использованный бинт", price: 6, tier: "uncommon", cat: "junk" },
  { id: "tsep_metall", name: "Обрывок цепи", price: 1, tier: "uncommon", cat: "junk" },
  { id: "lampa_nakal", name: "Лампочки", price: 9, tier: "uncommon", cat: "electro" },
  { id: "ugol_aktiv", name: "Уголь для пороховой смеси", price: 10, tier: "uncommon", cat: "ammo" },
  { id: "remen_stropa", name: "Нейлоновая стропа", price: 25, tier: "uncommon", cat: "armor" },
  { id: "rele_povorot", name: "Реле поворотов", price: 10, tier: "uncommon", cat: "electro" },
  { id: "kura_brezent", name: "Обрез плотного брезента", price: 15, tier: "uncommon", cat: "armor" },
  { id: "poroh_stary", name: "Слежавшийся порох", price: 10, tier: "uncommon", cat: "ammo" },
  { id: "sero_paket", name: "Пакет серы", price: 15, tier: "uncommon", cat: "ammo" },
  { id: "selitra_paket", name: "Пакет селитры", price: 15, tier: "uncommon", cat: "ammo" },
  { id: "rukoyatka_pistolet", name: "Бакелитовая рукоятка", price: 25, tier: "uncommon", cat: "weapon" },
  { id: "gajka_stvol", name: "Ствольная гайка", price: 15, tier: "uncommon", cat: "weapon" },
  { id: "nakladka_gaz", name: "Накладка газовой трубки", price: 15, tier: "uncommon", cat: "weapon" },
  { id: "podsumok_maly", name: "Малый подсумок", price: 30, tier: "uncommon", cat: "armor" },
  { id: "tsevye_derevo", name: "Деревянное цевьё", price: 17, tier: "uncommon", cat: "weapon" },
  { id: "tsevye_metall", name: "Металлическое цевьё", price: 17, tier: "uncommon", cat: "weapon" },
  { id: "tsevye_plastik", name: "Полимерное цевьё", price: 17, tier: "uncommon", cat: "weapon" },
  { id: "gazovaya_trubka", name: "Газовая трубка", price: 50, tier: "uncommon", cat: "weapon" },
  { id: "boyok", name: "Стальной боёк", price: 10, tier: "uncommon", cat: "weapon" },
  { id: "priklad_skladnoy", name: "Складной приклад", price: 20, tier: "uncommon", cat: "weapon" },
  { id: "zashchita_pah", name: "Паховый модуль", price: 50, tier: "uncommon", cat: "armor" },
  { id: "razgruzka_osnova", name: "Основа нагрудника", price: 25, tier: "uncommon", cat: "armor" },
  { id: "tkan_kevlar", name: "Кевлар ткань", price: 20, tier: "uncommon", cat: "armor" },
  { id: "stvol_pistolet", name: "Пистолетный ствол", price: 15, tier: "uncommon", cat: "weapon" },
  { id: "stvol_drobovik", name: "Оружейный ствол", price: 25, tier: "uncommon", cat: "weapon" },
  { id: "kolchuga_titan", name: "Титановая кольчуга", price: 35, tier: "uncommon", cat: "armor" },
  { id: "stvol_vintovka", name: "Винтовочный ствол", price: 100, tier: "uncommon", cat: "weapon" },
  { id: "trubka_gilza", name: "Пластиковая трубка гильзы", price: 50, tier: "rare", cat: "ammo" },
  { id: "rezinovy_uplot", name: "Резиновый уплотнитель", price: 80, tier: "rare", cat: "electro" },
  { id: "kozha_obrezki", name: "Обрезки грубой кожи", price: 45, tier: "rare", cat: "junk" },
  { id: "optika_linza", name: "Разбитая линза прицела", price: 70, tier: "rare", cat: "weapon" },
  { id: "tselik_zad", name: "Целик", price: 100, tier: "rare", cat: "weapon" },
  { id: "pruzhina_boevaya", name: "Боевая пружина", price: 80, tier: "rare", cat: "weapon" },
  { id: "boyok_ruzhye", name: "Боёк для двустволки", price: 70, tier: "rare", cat: "weapon" },
  { id: "kolchuga_polotno", name: "Фрагмент стальной кольчуги", price: 120, tier: "rare", cat: "armor" },
  { id: "sheptalo", name: "Шептало", price: 110, tier: "rare", cat: "weapon" },
  { id: "dula_tormoz", name: "Дульный тормоз-компенсатор", price: 60, tier: "rare", cat: "weapon" },
  { id: "chehol_bronezhilet", name: "Пустой чехол бронежилета", price: 100, tier: "rare", cat: "armor" },
  { id: "shitok_golen", name: "Бронещиток на голень", price: 150, tier: "rare", cat: "armor" },
  { id: "vkladysh_stvol", name: "Ствольный вкладыш", price: 150, tier: "rare", cat: "weapon" },
  { id: "usm_detali", name: "Детали УСМ", price: 200, tier: "rare", cat: "weapon" },
  { id: "zabralo_polikarbonat", name: "Забрало", price: 175, tier: "rare", cat: "armor" },
  { id: "zatvor_vintovka", name: "Продольно-скользящий затвор", price: 140, tier: "rare", cat: "weapon" },
  { id: "zatvor_ak", name: "Затворная рама", price: 190, tier: "rare", cat: "weapon" },
  { id: "plastina_titan", name: "Бронеплиты титановые", price: 300, tier: "rare", cat: "armor" },
  { id: "podschechnik", name: "Кожаный подщёчник", price: 500, tier: "legendary", cat: "weapon" },
  { id: "plastina_stal", name: "Стальная бронеплита", price: 2000, tier: "legendary", cat: "armor", note: "Опт от 50 шт.: скидка 10–20%" },
  { id: "plastina_polietilen", name: "Плита СВМПЭ", price: 2000, tier: "legendary", cat: "armor", note: "Опт от 50 шт.: скидка 10–20%" },
  { id: "amort_vstavka", name: "Демпферная вставка КАП", price: 2000, tier: "legendary", cat: "armor", note: "Опт от 50 шт.: скидка 10–20%" },
  { id: "iron", name: "Железо", price: 20, tier: "vanilla", cat: "vanilla" },
  { id: "diamond", name: "Алмазы", price: 50, tier: "vanilla", cat: "vanilla" },
  { id: "copper", name: "Медь", price: 5, tier: "vanilla", cat: "vanilla" },
  { id: "gold", name: "Золото", price: 5, tier: "vanilla", cat: "vanilla" },
  { id: "gunpowder", name: "Порох", price: 5, tier: "vanilla", cat: "vanilla" },
  { id: "podatnik_magazin", name: "Податчик патронов", price: 10, tier: "other", cat: "weapon", out: true },
  { id: "kryshka_stv_kor", name: "Крышка ствольной коробки", price: 10, tier: "other", cat: "weapon", out: true },
  { id: "transformator", name: "Трансформатор", price: 15, tier: "other", cat: "electro", out: true },
  { id: "knopka_tumbler", name: "Тумблер", price: 3, tier: "other", cat: "electro", out: true },
  { id: "rezistor_peremen", name: "Резистор", price: 3, tier: "other", cat: "electro", out: true },
  { id: "antena_teleskop", name: "Телескопическая антенна", price: 10, tier: "other", cat: "electro", out: true },
  { id: "amortizator_eva", name: "Лист ЭВА-пены", price: 30, tier: "other", cat: "armor", out: true },
  { id: "bronepaket_aramid", name: "Арамидный мягкий бронепакет", price: 150, tier: "other", cat: "armor", out: true },
  { id: "bmp_30mm_bt", name: "Снаряды 30 мм БТ", price: 288, tier: "other", cat: "tech", out: true },
  { id: "bmp_30mm_ofz", name: "Снаряды 30 мм ОФЗ", price: 296, tier: "other", cat: "tech", out: true },
  { id: "btr_belt_762", name: "Пулемётная лента 7.62 (БТР)", price: 640, tier: "other", cat: "tech", out: true },
  { id: "pkt_belt", name: "Лента ПКТ 7.62 (БМП)", price: 320, tier: "other", cat: "tech", out: true },
  { id: "tank_shell", name: "Снаряд 125 мм", price: 312, tier: "other", cat: "tech", out: true },
]

/** Legacy id -> current id, for backups and foreign localStorage. */
export const ALIASES: Record<string, string> = {"btr_belt":"btr_belt_762"} as const

/** Auto-craft systems; item ids reference the catalog. */
export const AUTO_GROUPS = [
  { id: "engine", title: "Двигатель", hint: "Охлаждение и обвес двигателя.", items: ["radiator_alyum"] },
  { id: "transmission", title: "Трансмиссия", hint: "Привод и подшипники.", items: ["shesternya_stal","podshipnik_rzhavy"] },
  { id: "electrics", title: "Электрика и приборы", hint: "Проводка, питание, свет и сигнал.", items: ["rele_povorot","lampa_nakal","provodka_zhgut","akkum_vzdut","batareyka_kron","izolenta_sinyaya"] },
  { id: "body", title: "Кузов и крепёж", hint: "Металл, трубки и крепёж.", items: ["bolt_gaika","armatura_kusok","zhest_list","trubka_med"] },
] as const

/** Tier-5 armor sets; price already includes the 15% assembly fee. */
export const ARMOR_SETS = [
  {
    id: "light", title: "Лёгкая броня тир-5", price: 42000, accent: "#6fb36b",
    resources: [["tkanevaya_vetosh", 13], ["tkan_kevlar", 61], ["nitki_nylon", 75], ["zerkalo_oskolok", 9], ["batareyka_kron", 22], ["kolchuga_titan", 39], ["kolchuga_polotno", 55], ["optika_linza", 9], ["plata_tv", 51], ["remen_stropa", 78], ["plastina_titan", 9], ["plastina_polietilen", 9], ["kozha_obrezki", 55], ["zaklepka_stal", 9]]
  },
  {
    id: "medium", title: "Средняя броня тир-5", price: 55000, accent: "#4f9fd4",
    resources: [["kolchuga_titan", 80], ["rezinovy_uplot", 39], ["tkan_kevlar", 73], ["zaklepka_stal", 192], ["podsumok_maly", 27], ["chehol_bronezhilet", 27], ["plastina_stal", 9], ["kolchuga_polotno", 99], ["remen_stropa", 39], ["kozha_obrezki", 94], ["probka_rezina", 21]]
  },
  {
    id: "heavy", title: "Тяжёлая броня тир-5", price: 66000, accent: "#d4a017",
    resources: [["zaklepka_stal", 34], ["kolchuga_titan", 75], ["tkan_kevlar", 130], ["rezinovy_uplot", 119], ["kolchuga_polotno", 82], ["zabralo_polikarbonat", 9], ["podsumok_maly", 9], ["zashchita_pah", 9], ["chehol_bronezhilet", 9], ["razgruzka_osnova", 9], ["plastina_titan", 9], ["motorchik", 26], ["nitki_nylon", 34], ["shitok_golen", 9], ["shesternya_stal", 51], ["kozha_obrezki", 73], ["remen_stropa", 26], ["probka_rezina", 21], ["amort_vstavka", 9], ["podshipnik_rzhavy", 26]]
  },
] as const

/** Non-catalog craft results (badcars / minecraft namespaces). */
export const CRAFT_ITEMS: Record<string, string> = {"badcars:ammo_assembly_table":"Стол сборки патронов","badcars:car_wrench":"Автомобильный ключ","badcars:empty_canister":"Пустая канистра","badcars:rail_layer":"Путеукладчик","badcars:uaz_assembly_table":"Стол сборки УАЗ","badcars:winch":"Лебёдка","minecraft:iron_ingot":"Железный слиток","minecraft:redstone":"Редстоун","minecraft:stick":"Палка"} as const

/** Craft grids: three rows of three, " " = empty slot. */
export const CRAFTS = [
  {
    id: "ammo_table", item: "badcars:ammo_assembly_table", count: 1,
    pattern: ["ZZZ","GPG","MMM"],
    key: {"G":"ittems:gilza_vintovka","M":"ittems:shlak_metall","P":"ittems:poroh_banka","Z":"ittems:zhest_list"}
  },
  {
    id: "car_wrench", item: "badcars:car_wrench", count: 1,
    pattern: ["BMB"," M "," M "],
    key: {"B":"ittems:bolt_gaika","M":"ittems:shlak_metall"}
  },
  {
    id: "canister", item: "badcars:empty_canister", count: 1,
    pattern: ["ZUZ","Z Z","ZZZ"],
    key: {"U":"ittems:rezinovy_uplot","Z":"ittems:zhest_list"}
  },
  {
    id: "rail_layer", item: "badcars:rail_layer", count: 1,
    pattern: ["II ","IRI"," SI"],
    key: {"I":"minecraft:iron_ingot","R":"minecraft:redstone","S":"minecraft:stick"}
  },
  {
    id: "uaz_table", item: "badcars:uaz_assembly_table", count: 1,
    pattern: ["ZZZ","BSB","MMM"],
    key: {"B":"ittems:bolt_gaika","M":"ittems:shlak_metall","S":"ittems:shesternya_stal","Z":"ittems:zhest_list"}
  },
  {
    id: "winch", item: "badcars:winch", count: 1,
    pattern: ["PMP","BSB","ZPZ"],
    key: {"B":"ittems:bolt_gaika","M":"ittems:motorchik","P":"ittems:provodka_zhgut","S":"ittems:shesternya_stal","Z":"ittems:zhest_list"}
  },
] as const

/** Default agent warehouses shipped with the site. */
export const DEFAULT_AGENTS = [
  {
    name: "OscarByOsa",
    role: "Участник фракции",
    items: [{ id: "radiator_alyum", qty: 10 }, { id: "akkum_vzdut", qty: 21 }, { id: "gilza_drobovik", qty: 84 }, { id: "gvozd_gnuty", qty: 66 }, { id: "priklad_derevo", qty: 5 }, { id: "diod_most", qty: 10 }, { id: "bint_gryazny", qty: 21 }, { id: "zatvor_ak", qty: 9 }, { id: "svinets_kartech", qty: 10 }, { id: "tsevye_metall", qty: 4 }, { id: "provod_katushka", qty: 5 }, { id: "nitki_nylon", qty: 73 }, { id: "kozha_obrezki", qty: 44 }, { id: "gazeta_soviet", qty: 141 }, { id: "tsep_metall", qty: 15 }, { id: "britva_opas", qty: 58 }, { id: "stvol_drobovik", qty: 10 }, { id: "selitra_paket", qty: 15 }, { id: "shesternya_stal", qty: 50 }, { id: "gajka_stvol", qty: 3 }, { id: "antena_teleskop", qty: 25 }, { id: "transformator", qty: 14 }, { id: "ochi_broken", qty: 74 }, { id: "magnit_ferrit", qty: 31 }, { id: "kolchuga_polotno", qty: 15 }, { id: "kolchuga_titan", qty: 12 }, { id: "tselik_zad", qty: 3 }, { id: "kondensator", qty: 76 }, { id: "zhest_list", qty: 184 }, { id: "tkan_kevlar", qty: 56 }, { id: "magazin_korpus", qty: 19 }, { id: "shnur_parakord", qty: 2 }, { id: "mednaya_obmotka", qty: 23 }, { id: "dinamik_maly", qty: 54 }, { id: "plastina_polietilen", qty: 5 }, { id: "boyok_ruzhye", qty: 4 }, { id: "ampula_steklo", qty: 25 }, { id: "pruzhina_boevaya", qty: 10 }, { id: "bronepaket_aramid", qty: 2 }, { id: "rukoyatka_pistolet", qty: 8 }, { id: "stvol_vintovka", qty: 3 }, { id: "pizh_voylok", qty: 73 }, { id: "amort_vstavka", qty: 2 }, { id: "gilza_sniper", qty: 18 }, { id: "tsevye_derevo", qty: 10 }, { id: "pulya_expansiv", qty: 78 }, { id: "sero_paket", qty: 15 }, { id: "gilza_pistolet", qty: 90 }, { id: "stvol_pistolet", qty: 22 }, { id: "podatnik_magazin", qty: 11 }, { id: "tsevye_plastik", qty: 10 }, { id: "tkanevaya_vetosh", qty: 35 }, { id: "batareyka_kron", qty: 143 }, { id: "rascheska_plast", qty: 63 }, { id: "rezistor_peremen", qty: 37 }, { id: "rezinovy_uplot", qty: 7 }, { id: "priklad_skladnoy", qty: 2 }, { id: "radiolampa", qty: 12 }, { id: "razgruzka_osnova", qty: 8 }, { id: "korobka_patrony", qty: 54 }, { id: "remen_stropa", qty: 76 }, { id: "drob_svinets", qty: 73 }, { id: "shlak_metall", qty: 61 }, { id: "zamok_navesnoy", qty: 13 }, { id: "izolyat_keram", qty: 1 }, { id: "moneta_sssr", qty: 135 }, { id: "dula_tormoz", qty: 3 }, { id: "provodka_zhgut", qty: 132 }, { id: "bolt_gaika", qty: 86 }, { id: "trubka_med", qty: 20 }, { id: "displej_nokia", qty: 36 }, { id: "chehol_bronezhilet", qty: 4 }, { id: "plata_tv", qty: 46 }, { id: "klyuch_rzhavy", qty: 103 }, { id: "sheptalo", qty: 2 }, { id: "knopka_tumbler", qty: 27 }, { id: "poroh_stary", qty: 52 }, { id: "motorchik", qty: 27 }, { id: "splav_svinets", qty: 6 }, { id: "banka_konservy", qty: 119 }, { id: "boyok", qty: 8 }, { id: "pulya_serdtsevin", qty: 28 }, { id: "vkladysh_stvol", qty: 4 }, { id: "rele_povorot", qty: 10 }, { id: "probka_rezina", qty: 22 }, { id: "plastina_titan", qty: 3 }, { id: "plastina_stal", qty: 1 }, { id: "plashka_mikro", qty: 26 }, { id: "ugol_aktiv", qty: 14 }, { id: "podsumok_maly", qty: 7 }, { id: "armatura_kusok", qty: 28 }, { id: "podschechnik", qty: 1 }, { id: "usm_detali", qty: 7 }, { id: "izolenta_sinyaya", qty: 22 }, { id: "optika_linza", qty: 4 }, { id: "lampa_nakal", qty: 1 }, { id: "zabralo_polikarbonat", qty: 6 }, { id: "zerkalo_oskolok", qty: 41 }, { id: "gazovaya_trubka", qty: 5 }, { id: "trubka_gilza", qty: 5 }, { id: "nakladka_gaz", qty: 3 }, { id: "gilza_vintovka", qty: 9 }, { id: "kura_brezent", qty: 2 }, { id: "kapsul_vosh", qty: 63 }, { id: "zashchita_pah", qty: 6 }, { id: "plashka_pamyat", qty: 6 }, { id: "zatvor_vintovka", qty: 6 }, { id: "zaklepka_stal", qty: 8 }, { id: "kryshka_stv_kor", qty: 1 }, { id: "poroh_banka", qty: 22 }, { id: "pulya_obolochka", qty: 10 }]
  },
  {
    name: "Clanzlo",
    role: "Участник фракции",
    items: []
  },
  {
    name: "KORBUT",
    role: "Участник фракции",
    items: []
  },
] as const

export const SEED: SeedData = {
  site: SITE_CONFIG,
  tiers: TIERS,
  cats: CATS,
  catalog: CATALOG,
  aliases: ALIASES,
  autoGroups: AUTO_GROUPS,
  armorSets: ARMOR_SETS,
  craftItems: CRAFT_ITEMS,
  crafts: CRAFTS,
  agents: DEFAULT_AGENTS
}
