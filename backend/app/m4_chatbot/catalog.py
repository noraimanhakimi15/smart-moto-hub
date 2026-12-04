"""Temporary chatbot inventory fixture; replace with database queries when wired."""

MOTORCYCLES = {
    1: {"id": 1, "brand": "Yamaha", "model": "Y15ZR", "engine_cc": 150},
    2: {"id": 2, "brand": "Honda", "model": "RS150R", "engine_cc": 150},
    3: {"id": 3, "brand": "Honda", "model": "Wave 125", "engine_cc": 125},
    4: {"id": 4, "brand": "Yamaha", "model": "LC135", "engine_cc": 135},
    5: {"id": 5, "brand": "Kawasaki", "model": "Ninja 250", "engine_cc": 250},
}

PRODUCTS = (
    {"id": 1, "sku": "SPK-Y15-428", "name": "Sprocket Set 428 (14T/42T)", "selling_price": 89.0, "stock_qty": 12, "is_active": True},
    {"id": 2, "sku": "CHN-428-130", "name": "Chain 428H 130L", "selling_price": 65.0, "stock_qty": 3, "is_active": True},
    {"id": 3, "sku": "BRK-RS-PAD", "name": "Brake Pad Front RS150", "selling_price": 35.0, "stock_qty": 20, "is_active": True},
    {"id": 4, "sku": "EXH-RB-Y15", "name": "Racing Boy Exhaust Y15ZR", "selling_price": 599.0, "stock_qty": 2, "is_active": True},
    {"id": 5, "sku": "OIL-MTL-10W40", "name": "Motul 5100 10W40 1L", "selling_price": 38.0, "stock_qty": 40, "is_active": True},
    {"id": 6, "sku": "TYR-70-90-17", "name": "Tyre 70/90-17 Front", "selling_price": 115.0, "stock_qty": 0, "is_active": True},
    {"id": 7, "sku": "BRK-WV-SHOE", "name": "Brake Shoe Rear Wave 125", "selling_price": 18.0, "stock_qty": 25, "is_active": True},
    {"id": 8, "sku": "SPK-NJ-520", "name": "Sprocket Set 520 Ninja 250", "selling_price": 175.0, "stock_qty": 4, "is_active": True},
)

PRODUCT_FITMENTS = {
    1: {1, 4},
    2: {1, 2, 4},
    3: {2},
    4: {1},
    5: {1, 2, 3, 4},
    6: {3},
    7: {3},
    8: {5},
}

SHOP_FACTS = (
    "Installation is available at the shop; labour charges depend on the part.",
    "Opening hours: Monday to Saturday, 10am to 7pm; closed Sunday.",
    "Unused parts in original packaging can be exchanged within 7 days.",
)


def compatible_in_stock_products(motorcycle_model_id, budget):
    if motorcycle_model_id is None:
        return []

    return [
        product.copy()
        for product in PRODUCTS
        if product["is_active"]
        and product["stock_qty"] > 0
        and motorcycle_model_id in PRODUCT_FITMENTS.get(product["id"], set())
        and (budget is None or product["selling_price"] <= budget)
    ]
