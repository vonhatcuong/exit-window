# Sản phẩm tương tự và vị trí của Exit Window (04/12/2026)

Khảo sát nhanh trước khi mở rộng insight bằng CoinGecko Analyst key. Mục tiêu người dùng: bot trader trên Solana.

## Đối thủ trực tiếp và gần

| Sản phẩm | Làm gì về "thoát lệnh" | Giao diện cho bot | Giá | Điểm yếu so với Exit Window |
|---|---|---|---|---|
| DeFade (defade.org) | Exit Liquidity Calculator: price impact cho lệnh bán 100$–100k$, "largest safe exit"; Dump Impact (ví lớn nhất xả hết); Position Stress Test (bạn bán sau khi insider bán); Insider Profit Pressure | REST 30 endpoint, MCP 15 tool, Telegram, extension | Free 3 scan/ngày; 59–169$/tháng | Chỉ tính **snapshot** vào pool hiện tại. Không có chiều thời gian (giờ xấu, pool lớn sập), không có loss budget, không có calibration công khai. Đóng nguồn |
| tradingcalc.io Rug Pull Checker + Swap Price Impact | Điểm rủi ro rug (mint/freeze/LP lock/metadata), dump-impact làm "context", price impact tĩnh | API + MCP, deterministic, "for bots screening before buying" | Free | Nguồn RugCheck/DexScreener/Jupiter, không có flow bán, không có capacity theo thời gian |
| OnchainCheck Token Risk MCP | Mô phỏng mua/bán (honeypot, tax), điểm 0–100, deployer record, watchlist 5 token, **webhook HMAC** khi risk/liquidity đổi | 27 tool MCP, trả tiền từng call bằng USDC qua x402 | 0,002–0,05$/call | Trả lời "bán được không", không trả lời "bán được bao nhiêu, khi nào" |
| GMGN / Birdeye / DexScreener / Photon / BullX | Holder, sniper, smart money, kline, thực thi lệnh; GMGN có OpenAPI cho bot | API (GMGN), terminal | Phí swap | Quản lý thoát = TP/SL/trailing theo **giá**, không theo thanh khoản |
| Hunter (bot mã nguồn mở, GitHub) | Thoát theo TP 10% / SL 3% / trailing 5% / volume giảm 50% / momentum; chia slice theo `min_slice_amount_usd`; lọc vào lệnh bằng ngưỡng thanh khoản tĩnh 250k$ từ DexScreener | Là bot, không phải dịch vụ | Mã nguồn mở | Đây là **khách hàng mẫu**: bot thật không có mô hình exit capacity, chỉ có ngưỡng tĩnh lúc vào |
| Máy tính PnL (fomobyte, bananagun, memecoinwatch) | PnL sau phí/slippage/tax | Không | Free | Tĩnh, nhập tay |

## Điều chưa ai làm, Exit Window đang làm

1. **Exit capacity có chiều thời gian**: P10 của capacity tham gia theo cửa sổ trượt 28 ngày, kịch bản pool lớn nhất ngừng, Exit Risk Replay theo loss budget. Đối thủ chỉ có "price impact lúc này".
2. **Live Proof**: lấy mẫu giao dịch mua USDC thật để kiểm chứng mô hình. Không đối thủ nào công bố calibration.
3. **Exit Ladder có báo giá Jupiter thật** cho từng lát.

## Điều đối thủ có mà Exit Window chưa có

- Webhook/alert cho bot (OnchainCheck có; DeFade đang làm). Exit Watch hiện chỉ hiện trên web.
- Góc nhìn ví: sniper, bundle, dev wallet (DeFade, GMGN). CoinGecko chỉ cho `top_traders`, `top_holders`, `wallet trades/pnl`; không nên đua ở mảng này trong 12 ngày.
- Sell-side flow 24h thật (đang dùng 400 lệnh gần nhất; Analyst `trades/range` giải quyết).
- Trả tiền từng call bằng USDC (x402) như một cách tích hợp Solana; hấp dẫn nhưng rủi ro về thời gian.

## Track Trading & Financial Markets: gợi ý chính thức khớp với mình

Trong 5 ý tưởng ban tổ chức nêu, ý số 4 **Execution-quality report** ("với các swap của một ví, so từng fill với giá thị trường tại thời điểm đó và cộng chi phí ẩn của slippage; dữ liệu: wallet trades, pool trades, OHLCV") là phần mở rộng tự nhiên của Exit Window và dùng đúng các endpoint Analyst mà key vừa mở. Ống kính chấm của track: "are the numbers right, and is the risk handled?". Track đang có 49 bài nộp.

## Endpoint Analyst đã xác nhận dùng được (JUP, 04/12)

`trades/range` (pool và token, cursor, 300/trang, tham số `from`/`to`), `top_traders`, `holders_chart`, token `ohlcv`, `trending_search`, `categories`, `new_pools`, `megafilter`. `liquidity_events` chỉ cho PumpSwap và Meteora DAMM v2 trên Solana. `wallets/{address}/pnl` cần `networks=solana`. Hạn mức 500 req/phút, 500k call/tháng, hết hạn 31/12.
