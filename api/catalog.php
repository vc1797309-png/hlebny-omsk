<?php
declare(strict_types=1);

function hlebny_catalog_route(string $method, string $path): bool
{
    if ($method === 'GET' && $path === '/hlebny/health') {
        $health = hlebny_pdo()->prepare('SELECT 1');
        $health->execute();
        hlebny_json(200, ['status' => 'ok']);
    }

    if ($method === 'GET' && $path === '/hlebny/stores') {
        hlebny_json(200, hlebny_store_rows());
    }

    if ($method === 'GET' && $path === '/hlebny/highlights') {
        $statement = hlebny_pdo()->prepare(
            'SELECT * FROM bakery_products WHERE is_available = 1 ORDER BY popularity DESC, id ASC LIMIT 4'
        );
        $statement->execute();
        $products = array_map('hlebny_product', $statement->fetchAll());
        $count = (int) hlebny_scalar('SELECT COUNT(*) FROM bakery_products WHERE is_available = 1');
        hlebny_json(200, [
            'products' => $products,
            'availableProductCount' => $count,
            'stores' => hlebny_store_rows(),
        ]);
    }

    if ($method === 'GET' && $path === '/hlebny/products') {
        $includeUnavailable = ($_GET['includeUnavailable'] ?? '') === 'true' ||
            ($_GET['includeUnavailable'] ?? '') === '1';
        if ($includeUnavailable) {
            hlebny_require_admin();
        }
        $where = [];
        $params = [];
        if (!$includeUnavailable) {
            $where[] = 'is_available = 1';
        }
        $category = $_GET['category'] ?? null;
        if (is_string($category) && $category !== '') {
            if (!in_array($category, HLEBNY_CATEGORIES, true)) {
                hlebny_error(400, 'Неизвестная категория.');
            }
            $where[] = 'category = :category';
            $params['category'] = $category;
        }
        $search = $_GET['search'] ?? null;
        if (is_string($search) && trim($search) !== '') {
            $where[] = '(name LIKE :search_name OR ingredients LIKE :search_ingredients)';
            $needle = '%' . str_replace(['%', '_'], ['\\%', '\\_'], trim($search)) . '%';
            $params['search_name'] = $needle;
            $params['search_ingredients'] = $needle;
        }
        $rawTags = $_GET['tags'] ?? [];
        $tags = is_array($rawTags) ? $rawTags : [$rawTags];
        $tags = array_values(array_filter($tags, 'is_string'));
        foreach ($tags as $index => $tag) {
            if (!in_array($tag, HLEBNY_TAGS, true)) {
                hlebny_error(400, 'Неизвестный фильтр товара.');
            }
            $key = 'tag_' . $index;
            $where[] = "JSON_CONTAINS(tags, JSON_QUOTE(:{$key}))";
            $params[$key] = $tag;
        }
        $sort = $_GET['sort'] ?? 'popular';
        if (!in_array($sort, ['popular', 'price_asc', 'price_desc', ''], true)) {
            hlebny_error(400, 'Неизвестный вариант сортировки.');
        }
        $orderBy = match ($sort) {
            'price_asc' => 'price ASC, id ASC',
            'price_desc' => 'price DESC, id ASC',
            'popular', '' => 'popularity DESC, id ASC',
            default => 'popularity DESC, id ASC',
        };
        $sql = 'SELECT * FROM bakery_products' .
            ($where ? ' WHERE ' . implode(' AND ', $where) : '') .
            ' ORDER BY ' . $orderBy;
        $statement = hlebny_pdo()->prepare($sql);
        $statement->execute($params);
        hlebny_json(200, array_map('hlebny_product', $statement->fetchAll()));
    }

    if ($method === 'GET' && preg_match('#^/hlebny/products/([1-9][0-9]*)$#', $path, $match)) {
        $statement = hlebny_pdo()->prepare('SELECT * FROM bakery_products WHERE id = :id LIMIT 1');
        $statement->execute(['id' => (int) $match[1]]);
        $product = $statement->fetch();
        if (!$product) {
            hlebny_error(404, 'Такой выпечки сейчас нет в каталоге.');
        }
        hlebny_json(200, hlebny_product($product));
    }

    return false;
}
