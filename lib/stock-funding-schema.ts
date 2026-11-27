export const stockFundingSchemaSql = `ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS funding_source text CHECK (funding_source IN ('sales','capital'));`;
