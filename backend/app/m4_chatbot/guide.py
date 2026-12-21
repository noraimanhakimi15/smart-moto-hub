"""Customer workflows used by the tutorial, chat shortcuts and Gemini."""
import re

# First match wins. Keep specific actions before generic ordering.
TOPICS = {
    "report": (r"report|complaint|aduan|lapor",
        "Report a problem", "My reports", "/shop/reports",
        "Open My account → Report a problem. Give a subject and explain what happened. Follow progress and replies in My reports, Notifications and your email. Never include passwords or bank details.",
        "Pilih My account → Report a problem. Beri tajuk dan butiran aduan. Semak My reports, Notifications dan e-mel untuk perkembangan. Jangan kongsi kata laluan atau maklumat bank."),
    "trade": (r"trade ?in|inspection|sell (?:my |a |an )?(?:used|second ?hand|old|part|item)|jual|tukar tambah|how (?:can|do) i sell",
        "Trade in an old part", "My orders", "/shop/orders",
        "Only staff can list used parts. After paying for a replacement, go to My account → Purchase & service history → All orders → Book inspection. Choose a slot and bring the old motorcycle part to X-One once confirmed. Staff inspect it, award points if accepted and can list reusable parts in Second-hand.",
        "Hanya staf boleh menyenaraikan barang terpakai. Selepas bayar alat ganti baharu, pilih My account → Purchase & service history → All orders → Book inspection. Pilih masa dan bawa komponen lama ke X-One selepas pengesahan. Staf akan periksa, beri mata jika diterima dan boleh senaraikan komponen yang masih elok."),
    "used": (r"second ?hand|used parts|terpakai|barang lama",
        "Shop second-hand", "Second-hand", "/shop?browse=used",
        "Open Second-hand for inspected parts. Check the condition, price and fitment before adding one to your cart. Only staff publish listings after inspection.",
        "Buka Second-hand. Semak keadaan, harga dan kesesuaian sebelum tambah ke troli. Hanya staf boleh senaraikan barang selepas pemeriksaan."),
    "points": (r"points?|redeem|rewards?|mata ganjaran|tebus",
        "Use your points", "My account", "/shop/account",
        "Check My account → Points. Earn 1 point per whole RM1 paid for items after discounts, plus points for accepted replacement trade-ins. Apply available points in Cart before placing your order. 100 points give RM1 off.",
        "Semak My account → Points. Dapat 1 mata bagi setiap RM1 penuh untuk barang selepas diskaun dan mata bagi trade-in yang diterima. Tebus di Cart sebelum Place order. 100 mata memberi diskaun RM1."),
    "returns": (r"returns?|refunds?|pulangan|bayaran balik",
        "Request a return", "Returns", "/shop/returns",
        "Open My account → Purchase & service history → All returns. Select an eligible order, explain the issue and submit your request. Check the same page for the shop’s decision.",
        "Buka My account → Purchase & service history → All returns. Pilih pesanan yang layak, nyatakan masalah dan hantar permohonan. Semak keputusan di halaman yang sama."),
    "install": (r"installation|install|pasang|pemasangan",
        "Book installation", "My orders", "/shop/orders",
        "After payment, go to My account → Purchase & service history → All orders. Choose Book installation on your order, select a time and enter your bike details. Wait for staff confirmation before visiting.",
        "Selepas bayar, buka My account → Purchase & service history → All orders. Pilih Book installation, masa dan maklumat motosikal. Tunggu pengesahan staf sebelum datang."),
    "book": (r"book(?:ing|ings)?|appointment|consultation|service slot|tempah|janji temu|servis",
        "Plan a workshop visit", "Book service", "/shop/book",
        "Open Book service for a consultation. Use Choose another week to jump ahead, select a time, enter bike details and describe the work. Follow the deposit prompt. Check My account → Purchase & service history → All bookings for confirmation.",
        "Buka Book service untuk konsultasi. Guna Choose another week, pilih masa, isi butiran motosikal dan kerja. Ikut arahan deposit. Semak My account → Purchase & service history → All bookings untuk pengesahan."),
    "track": (r"receipts?|resit|track(?:ing)?|status|where is my order|my orders|pickup|pick up|collect|cancel|batal|pesanan saya",
        "Track your order", "My orders", "/shop/orders",
        "Go to My account → Purchase & service history → All orders. Pending orders offer Pay now or Cancel pending. After payment, choose View receipt. Check courier tracking here or wait for Ready for pickup before collecting.",
        "Buka My account → Purchase & service history → All orders. Untuk pesanan belum dibayar, pilih Pay now atau Cancel pending. Selepas bayar, pilih View receipt. Semak nombor penghantaran atau tunggu Ready for pickup."),
    "payment": (r"pay(?:ment)?|fpx|invoice|bayar|invois|unpaid",
        "Finish payment", "My orders", "/shop/orders",
        "Request a demo e-invoice in Cart before payment if needed. Select Place order and confirm the simulated payment within 3 minutes. Never enter real bank credentials. Resume via All orders → Pay now before expiry. Unpaid orders then cancel automatically.",
        "Minta e-invois demo di Cart sebelum bayar jika perlu. Pilih Place order dan sahkan simulasi bayaran dalam 3 minit. Jangan masukkan kata laluan bank sebenar. Sambung melalui All orders → Pay now sebelum pesanan terbatal automatik."),
    "account": (r"password|log ?in|register|sign up|account|address|notification|daftar|alamat|kata laluan",
        "Manage your account", "My account", "/shop/account",
        "Use Log in → Create account to register or Forgot password? to request a reset email. After signing in, open My account for addresses, password changes and history. Notifications opens your inbox.",
        "Pilih Log in → Create account untuk daftar atau Forgot password? untuk e-mel tetapan semula. Buka My account untuk alamat, kata laluan dan sejarah. Notifications membuka peti masuk."),
    "order": (r"order|checkout|check out|how to buy|how do i buy|purchase|cart|beli|pesan|troli|delivery|penghantaran",
        "Place an order", "Cart", "/shop/cart",
        "Sign in, open a part in Shop, choose its variation and quantity, then select Add to cart. Open Cart and choose shop pickup or courier. For courier, enter a delivery address. Review your total and select Place order.",
        "Log masuk, buka produk di Shop, pilih variasi dan kuantiti, kemudian Add to cart. Buka Cart dan pilih ambil di kedai atau kurier. Untuk kurier, isi alamat. Semak jumlah dan pilih Place order."),
    "find": (r"tutorial|guide|new here|how to use|how do i use|navigate|how to find|cara guna|panduan|how to filter|getting started",
        "Find a part that fits", "Shop", "/shop",
        "Start in Shop. Search by part name or SKU and filter by bike model. Open a product to check fitment, stock and variations. Choose How to use in the header to replay this guide anytime.",
        "Mulakan di Shop. Cari nama atau SKU dan tapis ikut model motosikal. Buka produk untuk semak kesesuaian, stok dan variasi. Pilih How to use untuk panduan penuh."),
}

def steps():
    return [dict(title=TOPICS[k][1], label=TOPICS[k][2], path=TOPICS[k][3], text=TOPICS[k][4])
            for k in ("find", "order", "payment", "track", "install", "book", "trade", "used", "points", "returns", "account", "report")]

def match(question):
    text = re.sub(r"[^a-z0-9]+", " ", question.lower()).strip()
    malay = re.search(r"\b(cara|macam|bagaimana|saya|nak|boleh|jual|beli|semak|mana|tebus|bayar|pesanan|daftar|tempah|tukar|pasang|resit|barang|guna|untuk)\b", text)
    for key, (pattern, _, label, path, en, bm) in TOPICS.items():
        if re.search(r"\b(?:" + pattern + r")\b", text):
            return dict(reply=bm if malay else en, action=dict(label=label, path=path))
