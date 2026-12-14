export type DemoMenuItem = {
  id: string;
  name: string;
  category: string;
  description: string;
  price: number;
  illustration: string;
  artClass: string;
};

export const menuCategories = ["All", "Mains", "Sides", "Drinks"];

export const demoMenuItems: DemoMenuItem[] = [
  {
    id: "demo-main-1",
    name: "Grilled chicken plate",
    category: "Mains",
    description: "Sample grilled chicken with rice and greens.",
    price: 285,
    illustration: "🍗",
    artClass: "bg-[radial-gradient(ellipse_at_50%_50%,#f1d8a8_0%,#d3a66d_55%,#7c9271_100%)]",
  },
  {
    id: "demo-main-2",
    name: "Slow-cooked stew",
    category: "Mains",
    description: "A sample savory stew with seasonal vegetables.",
    price: 320,
    illustration: "🍲",
    artClass: "bg-[radial-gradient(ellipse_at_50%_50%,#f3d9b4_0%,#bb7650_55%,#596e56_100%)]",
  },
  {
    id: "demo-side-1",
    name: "Crispy spring rolls",
    category: "Sides",
    description: "Golden, crunchy bites with a dipping sauce.",
    price: 145,
    illustration: "🥟",
    artClass: "bg-[radial-gradient(ellipse_at_50%_50%,#f2dfb6_0%,#d49a5e_56%,#9ca17c_100%)]",
  },
  {
    id: "demo-drink-1",
    name: "Calamansi cooler",
    category: "Drinks",
    description: "A bright citrus drink served over ice.",
    price: 95,
    illustration: "🍋",
    artClass: "bg-[radial-gradient(ellipse_at_50%_50%,#edf0c5_0%,#b4bd70_55%,#728b67_100%)]",
  },
  {
    id: "demo-drink-2",
    name: "Iced coffee",
    category: "Drinks",
    description: "Chilled coffee with a smooth finish.",
    price: 120,
    illustration: "🧋",
    artClass: "bg-[radial-gradient(ellipse_at_50%_50%,#ead1b1_0%,#a87959_55%,#72816b_100%)]",
  },
  {
    id: "demo-side-2",
    name: "Fresh garden salad",
    category: "Sides",
    description: "A sample mix of crisp greens and fresh toppings.",
    price: 175,
    illustration: "🥗",
    artClass: "bg-[radial-gradient(ellipse_at_50%_50%,#e6edc9_0%,#a8b77d_55%,#607960_100%)]",
  },
];
