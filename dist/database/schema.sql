-- «Хлебный Омск» — MySQL 8 / MariaDB 10.5+.
-- Safe to import more than once: tables use IF NOT EXISTS and demo rows use INSERT IGNORE.
SET NAMES utf8mb4 COLLATE utf8mb4_unicode_ci;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS bakery_stores (
  id VARCHAR(32) NOT NULL,
  name VARCHAR(160) NOT NULL,
  district VARCHAR(160) NOT NULL,
  address VARCHAR(240) NOT NULL,
  phone VARCHAR(40) NOT NULL,
  hours VARCHAR(120) NOT NULL,
  sort_order TINYINT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bakery_products (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name VARCHAR(180) NOT NULL,
  slug VARCHAR(180) NOT NULL,
  category VARCHAR(24) NOT NULL,
  price INT UNSIGNED NOT NULL,
  weight_grams INT UNSIGNED NOT NULL,
  calories_per_100 SMALLINT UNSIGNED NOT NULL,
  ingredients TEXT NOT NULL,
  tags JSON NOT NULL,
  image_url VARCHAR(1000) NOT NULL,
  popularity INT UNSIGNED NOT NULL DEFAULT 0,
  is_available TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY bakery_products_slug_unique (slug),
  KEY bakery_products_category_idx (category),
  KEY bakery_products_availability_idx (is_available),
  KEY bakery_products_popularity_idx (popularity),
  CONSTRAINT bakery_products_category_check CHECK (category IN ('bread', 'bakery', 'cakes', 'desserts', 'drinks'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bakery_users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,
  login VARCHAR(80) NOT NULL,
  password_hash VARCHAR(255) DEFAULT NULL,
  display_name VARCHAR(160) NOT NULL,
  role VARCHAR(16) NOT NULL DEFAULT 'customer',
  phone VARCHAR(40) DEFAULT NULL,
  saved_address VARCHAR(500) DEFAULT NULL,
  favorite_store_id VARCHAR(32) DEFAULT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY bakery_users_email_unique (email),
  UNIQUE KEY bakery_users_login_unique (login),
  KEY bakery_users_store_idx (favorite_store_id),
  CONSTRAINT bakery_users_store_fk FOREIGN KEY (favorite_store_id) REFERENCES bakery_stores(id) ON DELETE SET NULL,
  CONSTRAINT bakery_users_role_check CHECK (role IN ('customer', 'admin'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bakery_sessions (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  token_hash CHAR(64) NOT NULL,
  user_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY bakery_sessions_token_hash_unique (token_hash),
  KEY bakery_sessions_user_idx (user_id),
  KEY bakery_sessions_expiry_idx (expires_at),
  CONSTRAINT bakery_sessions_user_fk FOREIGN KEY (user_id) REFERENCES bakery_users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bakery_orders (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_number VARCHAR(40) NOT NULL,
  user_id INT UNSIGNED DEFAULT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'accepted',
  fulfillment_type VARCHAR(16) NOT NULL,
  store_id VARCHAR(32) DEFAULT NULL,
  store_name VARCHAR(160) DEFAULT NULL,
  pickup_at DATETIME DEFAULT NULL,
  delivery_address VARCHAR(500) DEFAULT NULL,
  customer_name VARCHAR(160) NOT NULL,
  customer_phone VARCHAR(40) NOT NULL,
  customer_email VARCHAR(254) DEFAULT NULL,
  comment VARCHAR(500) DEFAULT NULL,
  items JSON NOT NULL,
  total INT UNSIGNED NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY bakery_orders_number_unique (order_number),
  KEY bakery_orders_user_idx (user_id),
  KEY bakery_orders_created_idx (created_at),
  KEY bakery_orders_status_idx (status),
  CONSTRAINT bakery_orders_user_fk FOREIGN KEY (user_id) REFERENCES bakery_users(id) ON DELETE SET NULL,
  CONSTRAINT bakery_orders_store_fk FOREIGN KEY (store_id) REFERENCES bakery_stores(id) ON DELETE SET NULL,
  CONSTRAINT bakery_orders_status_check CHECK (status IN ('accepted', 'baking', 'ready', 'completed', 'cancelled')),
  CONSTRAINT bakery_orders_fulfillment_check CHECK (fulfillment_type IN ('pickup', 'delivery'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS bakery_reservations (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  reservation_number VARCHAR(40) NOT NULL,
  user_id INT UNSIGNED DEFAULT NULL,
  kind VARCHAR(12) NOT NULL,
  store_id VARCHAR(32) NOT NULL,
  store_name VARCHAR(160) NOT NULL,
  reservation_date DATE NOT NULL,
  reservation_time TIME NOT NULL,
  guests TINYINT UNSIGNED NOT NULL,
  comment VARCHAR(1000) DEFAULT NULL,
  contact_name VARCHAR(160) NOT NULL,
  contact_phone VARCHAR(40) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'pending',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY bakery_reservations_number_unique (reservation_number),
  KEY bakery_reservations_user_idx (user_id),
  KEY bakery_reservations_date_idx (reservation_date),
  KEY bakery_reservations_status_idx (status),
  CONSTRAINT bakery_reservations_user_fk FOREIGN KEY (user_id) REFERENCES bakery_users(id) ON DELETE SET NULL,
  CONSTRAINT bakery_reservations_store_fk FOREIGN KEY (store_id) REFERENCES bakery_stores(id),
  CONSTRAINT bakery_reservations_kind_check CHECK (kind IN ('table', 'cake')),
  CONSTRAINT bakery_reservations_status_check CHECK (status IN ('pending', 'confirmed', 'cancelled', 'completed'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO bakery_stores (id, name, district, address, phone, hours, sort_order) VALUES
  ('center', 'Пекарня на Ленина', 'Центр', 'ул. Ленина, 12', '+7 (3812) 90-11-01', 'Ежедневно, 08:00–21:00', 1),
  ('left-bank', 'Пекарня на Комарова', 'Левый берег · Кировский округ', 'пр. Комарова, 21', '+7 (3812) 90-11-02', 'Ежедневно, 08:00–21:00', 2),
  ('neftyaniki', 'Пекарня на Мира', 'Нефтяники', 'пр. Мира, 19', '+7 (3812) 90-11-03', 'Ежедневно, 08:00–21:00', 3);

INSERT IGNORE INTO bakery_products
  (name, slug, category, price, weight_grams, calories_per_100, ingredients, tags, image_url, popularity, is_available, created_at)
VALUES
  ('Бородинский на закваске', 'borodinsky-sourdough', 'bread', 420, 650, 208, 'Ржаная мука, пшеничная мука, ржаной солод, кориандр, закваска, соль', JSON_ARRAY('bestseller', 'vegan'), 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=85', 98, 1, UTC_TIMESTAMP()),
  ('Ржаной хлеб на закваске', 'rye-sourdough', 'bread', 390, 700, 214, 'Ржаная мука, вода, ржаная закваска, морская соль', JSON_ARRAY('vegan', 'sugar-free'), 'https://images.unsplash.com/photo-1509440159596-0249088772ff?auto=format&fit=crop&w=900&q=85', 82, 1, UTC_TIMESTAMP()),
  ('Деревенский пшеничный', 'country-wheat', 'bread', 350, 500, 257, 'Пшеничная мука, вода, пшеничная закваска, оливковое масло, соль', JSON_ARRAY('vegan', 'fresh-from-oven'), 'https://images.unsplash.com/photo-1534620808146-d33bb39128b2?auto=format&fit=crop&w=900&q=85', 71, 1, UTC_TIMESTAMP()),
  ('Чиабатта с оливковым маслом', 'ciabatta-olive-oil', 'bread', 280, 300, 265, 'Пшеничная мука, вода, оливковое масло, закваска, соль', JSON_ARRAY('vegan', 'fresh-from-oven'), 'https://images.unsplash.com/photo-1549931319-a545dcf3bc73?auto=format&fit=crop&w=900&q=85', 76, 1, UTC_TIMESTAMP()),
  ('Круассан с миндальным кремом', 'almond-croissant', 'bakery', 290, 120, 418, 'Слоёное тесто на сливочном масле, миндальный крем, лепестки миндаля', JSON_ARRAY('bestseller', 'fresh-from-oven'), 'https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=900&q=85', 100, 1, UTC_TIMESTAMP()),
  ('Круассан классический', 'classic-croissant', 'bakery', 210, 90, 406, 'Пшеничная мука, сливочное масло, молоко, яйца, сахар, соль', JSON_ARRAY('fresh-from-oven'), 'https://images.unsplash.com/photo-1530610476181-d83430b64dcd?auto=format&fit=crop&w=900&q=85', 87, 1, UTC_TIMESTAMP()),
  ('Сибирский пирог с брусникой', 'siberian-lingonberry-pie', 'bakery', 890, 600, 286, 'Песочное тесто, брусника, сметана, сливочное масло, сахар, яйца', JSON_ARRAY('bestseller'), 'https://images.unsplash.com/photo-1519915028121-7d3463d20b13?auto=format&fit=crop&w=900&q=85', 93, 1, UTC_TIMESTAMP()),
  ('Медовик с цветочным мёдом', 'honey-cake', 'cakes', 1950, 1200, 354, 'Медовые коржи, цветочный мёд, сметанный крем, сливки', JSON_ARRAY('bestseller'), 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=900&q=85', 96, 1, UTC_TIMESTAMP()),
  ('Сметанник с ванилью', 'vanilla-smetannik', 'cakes', 1790, 1100, 318, 'Бисквит, натуральная сметана, сливки, ваниль, сахар', JSON_ARRAY(), 'https://images.unsplash.com/photo-1565958011703-44f9829ba187?auto=format&fit=crop&w=900&q=85', 68, 1, UTC_TIMESTAMP()),
  ('Шу с ванильным кремом', 'choux-vanilla', 'desserts', 180, 75, 326, 'Заварное тесто, молоко, сливки, яйца, натуральная ваниль', JSON_ARRAY(), 'https://images.unsplash.com/photo-1488477181946-6428a0291777?auto=format&fit=crop&w=900&q=85', 74, 1, UTC_TIMESTAMP()),
  ('Тарт с лимонным курдом', 'lemon-curd-tart', 'desserts', 320, 130, 302, 'Песочное тесто, лимон, яйца, сливочное масло, сливки', JSON_ARRAY(), 'https://images.unsplash.com/photo-1519869325930-281384150729?auto=format&fit=crop&w=900&q=85', 64, 1, UTC_TIMESTAMP()),
  ('Капучино на выбор', 'cappuccino', 'drinks', 220, 250, 48, 'Эспрессо, молоко; по запросу — овсяный напиток', JSON_ARRAY('bestseller'), 'https://images.unsplash.com/photo-1534778101976-62847782c213?auto=format&fit=crop&w=900&q=85', 91, 1, UTC_TIMESTAMP());
