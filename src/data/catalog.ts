import type { BodyStyle, Fuel } from "../domain/types.ts";

export interface CatalogEntry {
  make: string;
  model: string;
  body: BodyStyle;
  fuels: Fuel[];
  trims: string[];
  /** Made-up price of a new one, in dollars. */
  newPrice: number;
}

/** Real model names, made-up prices. */
export const CATALOG: CatalogEntry[] = [
  { make: "Toyota", model: "RAV4", body: "SUV", fuels: ["Gas", "Hybrid"], trims: ["LE", "XLE", "Limited"], newPrice: 31000 },
  { make: "Toyota", model: "Camry", body: "Sedan", fuels: ["Gas", "Hybrid"], trims: ["LE", "SE", "XSE"], newPrice: 28500 },
  { make: "Toyota", model: "Tacoma", body: "Truck", fuels: ["Gas"], trims: ["SR5", "TRD Sport"], newPrice: 36000 },
  { make: "Toyota", model: "Sienna", body: "Minivan", fuels: ["Hybrid"], trims: ["LE", "XLE"], newPrice: 39500 },
  { make: "Honda", model: "CR-V", body: "SUV", fuels: ["Gas", "Hybrid"], trims: ["LX", "EX", "EX-L", "Touring"], newPrice: 31500 },
  { make: "Honda", model: "Civic", body: "Sedan", fuels: ["Gas"], trims: ["LX", "Sport", "EX"], newPrice: 25000 },
  { make: "Honda", model: "Accord", body: "Sedan", fuels: ["Gas", "Hybrid"], trims: ["LX", "Sport", "Touring"], newPrice: 29500 },
  { make: "Honda", model: "Odyssey", body: "Minivan", fuels: ["Gas"], trims: ["EX", "EX-L", "Touring"], newPrice: 40000 },
  { make: "Ford", model: "F-150", body: "Truck", fuels: ["Gas", "Hybrid"], trims: ["XL", "XLT", "Lariat"], newPrice: 43000 },
  { make: "Ford", model: "Escape", body: "SUV", fuels: ["Gas", "Hybrid"], trims: ["S", "SE", "SEL"], newPrice: 30000 },
  { make: "Ford", model: "Explorer", body: "SUV", fuels: ["Gas"], trims: ["Base", "XLT", "Limited"], newPrice: 39000 },
  { make: "Chevrolet", model: "Equinox", body: "SUV", fuels: ["Gas"], trims: ["LS", "LT", "RS"], newPrice: 28500 },
  { make: "Chevrolet", model: "Silverado 1500", body: "Truck", fuels: ["Gas"], trims: ["WT", "LT", "RST"], newPrice: 42500 },
  { make: "Nissan", model: "Rogue", body: "SUV", fuels: ["Gas"], trims: ["S", "SV", "SL"], newPrice: 29500 },
  { make: "Nissan", model: "Altima", body: "Sedan", fuels: ["Gas"], trims: ["S", "SV", "SR"], newPrice: 26500 },
  { make: "Hyundai", model: "Tucson", body: "SUV", fuels: ["Gas", "Hybrid"], trims: ["SE", "SEL", "Limited"], newPrice: 29000 },
  { make: "Hyundai", model: "Elantra", body: "Sedan", fuels: ["Gas", "Hybrid"], trims: ["SE", "SEL", "Limited"], newPrice: 22500 },
  { make: "Kia", model: "Telluride", body: "SUV", fuels: ["Gas"], trims: ["LX", "EX", "SX"], newPrice: 40000 },
  { make: "Kia", model: "Sportage", body: "SUV", fuels: ["Gas", "Hybrid"], trims: ["LX", "EX", "SX"], newPrice: 28500 },
  { make: "Mazda", model: "CX-5", body: "SUV", fuels: ["Gas"], trims: ["Select", "Preferred", "Premium"], newPrice: 30500 },
  { make: "Subaru", model: "Outback", body: "SUV", fuels: ["Gas"], trims: ["Base", "Premium", "Limited"], newPrice: 32000 },
  { make: "Tesla", model: "Model 3", body: "Sedan", fuels: ["Electric"], trims: ["Long Range", "Performance"], newPrice: 43000 },
  { make: "Tesla", model: "Model Y", body: "SUV", fuels: ["Electric"], trims: ["Long Range", "Performance"], newPrice: 49000 },
  { make: "Jeep", model: "Grand Cherokee", body: "SUV", fuels: ["Gas"], trims: ["Laredo", "Limited"], newPrice: 43500 },
];
