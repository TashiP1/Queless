ALTER TABLE restaurants
  ADD COLUMN IF NOT EXISTS address text,
  ADD COLUMN IF NOT EXISTS latitude double precision CHECK (latitude BETWEEN -85 AND 85),
  ADD COLUMN IF NOT EXISTS longitude double precision CHECK (longitude BETWEEN -180 AND 180);

-- Approximate Thimphu map pins for the two fictional assessment restaurants.
UPDATE restaurants
SET latitude = demo.latitude, longitude = demo.longitude
FROM (VALUES
  ('garden-bistro', 27.4747, 89.6376),
  ('mountain-cafe', 27.4699, 89.6340)
) AS demo(id, latitude, longitude)
WHERE restaurants.id = demo.id AND restaurants.latitude IS NULL AND restaurants.longitude IS NULL;
