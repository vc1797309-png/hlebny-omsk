export const bakeryStores = [
  {
    id: "center",
    name: "Пекарня на Ленина",
    district: "Центр",
    address: "ул. Ленина, 12",
    phone: "+7 (3812) 90-11-01",
    hours: "Ежедневно, 08:00–21:00",
  },
  {
    id: "left-bank",
    name: "Пекарня на Комарова",
    district: "Левый берег · Кировский округ",
    address: "пр. Комарова, 21",
    phone: "+7 (3812) 90-11-02",
    hours: "Ежедневно, 08:00–21:00",
  },
  {
    id: "neftyaniki",
    name: "Пекарня на Мира",
    district: "Нефтяники",
    address: "пр. Мира, 19",
    phone: "+7 (3812) 90-11-03",
    hours: "Ежедневно, 08:00–21:00",
  },
] as const;

export type BakeryStore = (typeof bakeryStores)[number];

export function findBakeryStore(id: string | null | undefined): BakeryStore | undefined {
  return bakeryStores.find((store) => store.id === id);
}
