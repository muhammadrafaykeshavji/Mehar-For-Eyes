ALTER TABLE site_settings
  ALTER COLUMN whatsapp_number SET DEFAULT '923213763432',
  ALTER COLUMN phone_number SET DEFAULT '923213763432',
  ALTER COLUMN address_street SET DEFAULT 'Shop No. 1, Habib Manzil, beside Shell Petrol Pump, Soldier Bazar No. 2',
  ALTER COLUMN address_city SET DEFAULT 'Karachi',
  ALTER COLUMN address_region SET DEFAULT 'Sindh',
  ALTER COLUMN hero_badge SET DEFAULT 'HAUTE OPTIQUE // KARACHI ATELIER';

UPDATE site_settings
SET
  whatsapp_number = CASE WHEN whatsapp_number = '923000000000' THEN '923213763432' ELSE whatsapp_number END,
  phone_number    = CASE WHEN phone_number = '923000000000' THEN '923213763432' ELSE phone_number END,
  address_street  = CASE WHEN address_street = 'Main Commercial Area' THEN 'Shop No. 1, Habib Manzil, beside Shell Petrol Pump, Soldier Bazar No. 2' ELSE address_street END,
  address_city    = CASE WHEN address_city = 'Lahore' THEN 'Karachi' ELSE address_city END,
  address_region  = CASE WHEN address_region = 'Punjab' THEN 'Sindh' ELSE address_region END,
  map_embed_url   = CASE WHEN map_embed_url = '' THEN 'https://www.google.com/maps?q=Mehar+For+Eyes+Soldier+Bazar+Karachi&ll=24.8756603,67.0316521&z=16&output=embed' ELSE map_embed_url END,
  hero_badge      = CASE WHEN hero_badge = 'IN-HOUSE OPTICAL LAB · LAHORE' OR hero_badge = 'ARCHIVE EDITION // LAHORE OPTICAL ATELIER' THEN 'HAUTE OPTIQUE // KARACHI ATELIER' ELSE hero_badge END
WHERE id = 1;
