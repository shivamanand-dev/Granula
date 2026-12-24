import { parsePricePaise } from "../../blog-editor/utils/price.js";
import { IMAGE_PRICING } from "../config/imageEditor.config.js";

export function validPrice(value) {
  return (
    value === null ||
    (Number.isSafeInteger(value) &&
      value >= IMAGE_PRICING.minPriceMinor &&
      value <= IMAGE_PRICING.maxPriceMinor)
  );
}
export function parseRegionPrice(value) {
  if (!value.trim()) return null;
  const price = parsePricePaise(value);
  if (!validPrice(price))
    throw new Error("Enter a price between ₹1 and ₹1,000.");
  return price;
}
