export const PALETTE = [
  ["#861F38", "Morello"],
  ["#B84A72", "Framboesa"],
  ["#C98E9B", "Rosa"],
  ["#D66D5C", "Coral"],
  ["#CB9165", "Terracota"],
  ["#BA7547", "Cobre"],
  ["#D4BB76", "Dourado"],
  ["#BDA347", "Mostarda"],
  ["#819783", "Sálvia"],
  ["#527D52", "Floresta"],
  ["#3A887B", "Jade"],
  ["#709B9E", "Azul"],
  ["#4688BA", "Céu"],
  ["#586CB2", "Índigo"],
  ["#8E93AD", "Lavanda"],
  ["#A88DAF", "Lilás"],
  ["#80579A", "Ameixa"],
  ["#8C7674", "Taupe"],
  ["#686B72", "Grafite"],
  ["#A7A29B", "Pedra"],
];

export function colorName(color: string) {
  return PALETTE.find(([value]) => value === color)?.[1] ?? color;
}
