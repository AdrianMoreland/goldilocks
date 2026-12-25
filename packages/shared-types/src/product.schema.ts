import { z } from 'zod';
import {MetalTypeEnum} from "./spot-price.schema";

// ============================================================================
// PRODUCT WRAPPERS
// ============================================================================
const isoDateString = z.preprocess((val) => {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string') return val;
  return undefined;
}, z.iso.datetime());

/**
 * Bar or coin, as chosen when the product was created. Nullable: products
 * created before this field existed have none, and the table then falls back
 * to inferring it from the name ("… Bar").
 */
export const ProductCategoryEnum = z.enum(['BAR', 'COIN']);
export type ProductCategory = z.infer<typeof ProductCategoryEnum>;

export const ProductSchema = z.object({
  id: z.number(),
  sku: z.string(),
  name: z.string(),
  metalType: MetalTypeEnum,

  weight: z.number(),

  spotPrice: z.number(),
  spreadBuy: z.number(),
  spreadSell: z.number(),

  vatRate: z.number(),

  category: ProductCategoryEnum.nullable().optional(),

  description: z.string(),

  // Calculated fields
  // Raw market value of this product's own weight at the current spot price
  // (spot / troy oz * weight) - no premium/discount/VAT applied. Distinct
  // from `spotPrice`, which is the flat per-ounce metal price and is the
  // same for every product of a metal; this is what the product table's
  // "Market Price" column shows per row.
  marketValue: z.number(),
  priceSell: z.number(),
  priceSellVatExcl: z.number(),
  priceBuy: z.number(),

  stock: z.number(),
  isActive: z.boolean(),

  updatedAt: isoDateString,
  createdAt: isoDateString,
});

// Raw product - what the data source actually stores, before any pricing
// calculation is applied. This is the type providers (Prisma/Redis-aware)
// hand to pure pricing functions and services. No spotPrice, no priceSell/
// priceBuy, no isActive - those only exist after calculateProductPrice().
export const RawProductSchema = z.object({
  id: z.number(),
  sku: z.string(),
  name: z.string(),
  metalType: MetalTypeEnum,
  weight: z.number(),
  spreadBuy: z.number(),
  spreadSell: z.number(),
  vatRate: z.number(),
  stock: z.number(),
  isActive: z.boolean(),
  category: ProductCategoryEnum.nullable().optional(),
  description: z.string().nullable().optional(),
  /** Staff-written text shown on the public shop's product page. Never the admin `description`. */
  shopDescription: z.string().nullable().optional(),
  createdAt: isoDateString,
  updatedAt: isoDateString,
});

// Create Product DTO schema
export const CreateProductDtoSchema = z.object({
  sku: z.string().max(64),
  name: z.string().max(200),
  metalType: MetalTypeEnum,
  weight: z.number(),
  spreadBuy: z.number(),
  spreadSell: z.number(),
  vatRate: z.number(),
  stock: z.number(),
  category: ProductCategoryEnum.nullable().optional(),
  description: z.string().max(2000).optional(),
});

export const UpdateProductFullDtoSchema = ProductSchema.omit({ id: true, createdAt: true, updatedAt: true }).partial().extend({
  // still allow explicit optional overrides for calculated/update-only fields
  priceSell: z.number().optional(),
  priceBuy: z.number().optional(),
  isActive: z.boolean().optional(),
  // Wider than the create limits, so a product saved before these existed can still be edited.
  sku: z.string().max(200).optional(),
  name: z.string().max(500).optional(),
  description: z.string().max(20_000).optional(),
  // The `updatedAt` the edit form was opened with. When given and the product has changed since, the
  // API refuses the save (409) instead of silently overwriting another admin's change. Optional so
  // callers that do not send it behave as before.
  expectedUpdatedAt: z.iso.datetime().optional(),
});


export const SHOP_DESCRIPTION_MAX = 2000;

/** PATCH of the shop text alone; an empty string removes it from the shop. */
export const UpdateShopDescriptionSchema = z.object({
  shopDescription: z.string().trim().max(SHOP_DESCRIPTION_MAX),
  /** As on a product edit: the save is refused (409) if the product changed since this was read. */
  expectedUpdatedAt: z.iso.datetime().optional(),
});
export type UpdateShopDescription = z.infer<typeof UpdateShopDescriptionSchema>;

export const UpdateStockRequestSchema = z.object({
  stock_quantity: z.number().int().nonnegative(),
});
export type UpdateStockRequest = z.infer<typeof UpdateStockRequestSchema>;

export const ProductsSchema = z.array(ProductSchema);
export const ProductArraySchema = z.array(ProductSchema);
export const ProductMapSchema = z.record(MetalTypeEnum, ProductSchema);
export type Product = z.infer<typeof ProductSchema>;
export type Products = z.infer<typeof ProductsSchema>;
export type ProductMapDTO = z.infer<typeof ProductMapSchema>;
export type UpdateProductFullDto = z.infer<typeof UpdateProductFullDtoSchema>;
export type CreateProductDto = z.infer<typeof CreateProductDtoSchema>;
export type RawProduct = z.infer<typeof RawProductSchema>;