export const parts = {
  display: {name: 'Дисплей', offset: [-1.16, 0.88, -1.15]},
  keyboard: {name: 'Клавиатура и тачпад', offset: [1.30, 1.07, -0.87]},
  board: {name: 'Системная плата', offset: [-1.36, 0.42, 0.53]},
  cooling: {name: 'Охлаждение', offset: [1.85, 2.56, 0.45]},
  storage: {name: 'Накопитель', offset: [2.47, 0.50, 0.58]},
  battery: {name: 'Батарея', offset: [-1.98, 0.65, 1.54]},
  base: {name: 'Корпус', offset: [1.05, -0.55, 0.60]},
} satisfies Record<string, {name: string; offset: [number, number, number]}>;

export type PartId = keyof typeof parts;
export const partIds = Object.keys(parts) as PartId[];
type Specs = Record<PartId, ReadonlyArray<readonly [string, string]>>;

export type Product = {
  id: string;
  name: string;
  category: 'Ультрабуки' | 'Для работы' | 'Игровые';
  specs: string;
  screen: string;
  price: number;
  glow: string;
  components: Specs;
};

export const products: Product[] = [
  {
    id: 'air', name: 'Orbit Air 14', category: 'Ультрабуки', specs: 'Ryzen 7 · 16 ГБ · 512 ГБ SSD',
    screen: '14″ OLED', price: 74990, glow: '#2a351b',
    components: {
      display: [['Панель', '14″ OLED'], ['Разрешение', '2880 × 1800'], ['Частота', '90 Гц']],
      keyboard: [['Клавиатура', 'Низкопрофильная, белая подсветка'], ['Тачпад', 'Стеклянная поверхность']],
      board: [['Процессор', 'AMD Ryzen 7'], ['Графика', 'Встроенная Radeon'], ['Память', '16 ГБ LPDDR5X']],
      cooling: [['Вентиляторы', '1'], ['Теплоотвод', 'Медная трубка и радиатор']],
      storage: [['Объём', '512 ГБ'], ['Формат', 'M.2 NVMe, PCIe 4.0']],
      battery: [['Ёмкость', '56 Вт·ч'], ['Тип', 'Литий-ионная, 4 ячейки']],
      base: [['Материал корпуса', 'Шлифованный алюминий'], ['Разъёмы', '2 × USB‑C, аудио 3,5 мм']],
    },
  },
  {
    id: 'studio', name: 'Orbit Studio 16', category: 'Для работы', specs: 'Core Ultra 7 · 32 ГБ · 1 ТБ SSD',
    screen: '16″ IPS', price: 104990, glow: '#1c3041',
    components: {
      display: [['Панель', '16″ IPS'], ['Разрешение', '2560 × 1600'], ['Частота', '120 Гц']],
      keyboard: [['Клавиатура', 'Клавиши с белой подсветкой'], ['Тачпад', 'Увеличенный стеклянный'], ['Звук', 'Динамики по бокам']],
      board: [['Процессор', 'Intel Core Ultra 7'], ['Графика', 'Встроенная Intel Arc'], ['Память', '32 ГБ LPDDR5X']],
      cooling: [['Вентиляторы', '2'], ['Теплоотвод', 'Две медные трубки и радиаторы']],
      storage: [['Объём', '1 ТБ'], ['Формат', 'M.2 NVMe, PCIe 4.0']],
      battery: [['Ёмкость', '80 Вт·ч'], ['Тип', 'Литий-ионная, 4 ячейки']],
      base: [['Материал корпуса', 'Шлифованный алюминий'], ['Разъёмы', '2 × USB‑C, USB‑A, HDMI, аудио 3,5 мм']],
    },
  },
  {
    id: 'blade', name: 'Orbit Blade 16', category: 'Игровые', specs: 'Ryzen 9 · RTX 5070 · 32 ГБ',
    screen: '16″ QHD · 165 Гц', price: 139990, glow: '#362342',
    components: {
      display: [['Панель', '16″ QHD+'], ['Разрешение', '2560 × 1600'], ['Частота', '165 Гц']],
      keyboard: [['Клавиатура', 'Клавиши с RGB-подсветкой'], ['Тачпад', 'Стеклянная поверхность']],
      board: [['Процессор', 'AMD Ryzen 9'], ['Видеокарта', 'NVIDIA GeForce RTX 5070 Laptop'], ['Память', '32 ГБ DDR5']],
      cooling: [['Вентиляторы', '2'], ['Теплоотвод', 'Три медные трубки и две контактные пластины']],
      storage: [['Объём', '1 ТБ'], ['Формат', 'M.2 NVMe, PCIe 4.0']],
      battery: [['Ёмкость', '90 Вт·ч'], ['Тип', 'Литий-ионная, 4 ячейки']],
      base: [['Материал корпуса', 'Шлифованный алюминий'], ['Разъёмы', '2 × USB‑C, 2 × USB‑A, HDMI, аудио 3,5 мм']],
    },
  },
];
