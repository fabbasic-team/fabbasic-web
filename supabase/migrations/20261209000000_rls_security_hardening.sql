-- ==============================================================================
-- FAB BASIC: RLS Security Hardening (Prevent public PII dump on orders)
-- Run in Supabase Dashboard > SQL Editor
-- ==============================================================================

-- Remove overly permissive public SELECT/INSERT policies on orders & order_items.
-- All checkout, order tracking, and admin operations run securely via server APIs
-- using service_role (with scoped/non-PII responses on /api/orders/track).

DROP POLICY IF EXISTS "Public can place orders" ON public.orders;
DROP POLICY IF EXISTS "Public can view own order by number" ON public.orders;
DROP POLICY IF EXISTS "Public can insert order items" ON public.order_items;
DROP POLICY IF EXISTS "Public can view order items" ON public.order_items;

REVOKE SELECT, INSERT ON public.orders FROM anon, authenticated;
REVOKE SELECT, INSERT ON public.order_items FROM anon, authenticated;

-- Ensure default order_status for newly created rows is 'placed' (never 'confirmed' before payment)
ALTER TABLE public.orders ALTER COLUMN order_status SET DEFAULT 'placed';
