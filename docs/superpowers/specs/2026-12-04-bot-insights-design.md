# Exit Window cho bot trader: insight từ CoinGecko Analyst + giao diện trình diễn (04/12/2026)

## Ý định và lý do

Exit Window trả lời "bán được bao nhiêu một cách đáng tin" cho token Solana. Người dùng đích là bot trader: người viết hoặc vận hành bot vào lệnh theo ngưỡng thanh khoản tĩnh và thoát theo giá (TP/SL/trailing), nên không biết lúc thoát pool chịu được bao nhiêu. Khảo sát (docs/research/competitors-2026-12-04.md) cho thấy đối thủ (DeFade, OnchainCheck, tradingcalc, GMGN) chỉ cho "price impact lúc này" hoặc "bán được không"; không ai có capacity theo thời gian, loss budget và calibration công khai. Key Analyst mở thêm trades theo khoảng thời gian, top traders, holders chart, wallet trades, Blink là cách tích hợp Solana rõ nhất. Hạn nộp hackathon 15/12 23:59 UTC; tiêu chí của track: "numbers right, risk handled", Solana integration, UX và demo 3 phút.

## Mục tiêu

1. Một lệnh cho bot: `plan_exit` (HTTP và MCP) trả về capacity hiện tại và P10, ladder với báo giá Jupiter, flow bán 24h thật, mức chi phối của top traders, xu hướng holder, blockers, độ tin cậy, mốc thời gian.
2. Exit Watch đẩy webhook ký HMAC khi capacity co lại, có lệnh bán lớn, hoặc blocker mới.
3. Execution-quality report theo ví: từng lệnh bán của ví so với giá tham chiếu cùng phút, tổng chi phí ẩn, đối chiếu với ladder của Exit Window. Ví kết nối tự điền địa chỉ.
4. Blink `/actions/exit`: bán một lát qua Jupiter bằng ví người dùng (giao dịch do Jupiter dựng, người dùng ký).
5. Giao diện đẹp và kể được câu chuyện: trang chủ, trang market, trang ví, trang tích hợp cho bot. Ghi nguồn CoinGecko ở mọi chỗ hiện dữ liệu.

## Core logic: giá trị nằm ở mô hình, không ở việc gọi API

Ai cũng gọi được CoinGecko. Thứ không ai có là cách Exit Window biến trade-level data thành quyết định. Mô hình hiện có (P10 capacity 28 ngày, kịch bản pool lớn nhất ngừng, Exit Risk Replay theo loss budget, Live Proof) giữ nguyên; đợt này thêm bốn thành phần tính toán trong `lib/exit-model.js`, mỗi cái có test trên fixture và công thức ghi trong `docs/methodology.md`:

1. **Realized impact curve (lambda)**: gom trades/range 24h theo phút, ghép với nến phút của pool, hồi quy |return phút| theo net sell volume (USD) → hệ số impact `lambda` (% giá mỗi 1k$ bán ròng), kèm R² và số phút mẫu. Từ đó suy `capacityForBudgetUsd = lossBudget / lambda` và đường cong "bán X$ thì kỳ vọng trượt Y%". Đây là impact đo từ lịch sử thật, không phải báo giá tức thời của Jupiter; hai số này đặt cạnh nhau để lộ chênh lệch.
2. **Exit timing profile**: từ 28 ngày nến giờ đã có, tính capacity theo giờ UTC (median và P10 từng giờ trong ngày) → "cửa sổ tốt nhất để thoát trong 24h tới" và "giờ cấm". Bot lên lịch bán theo đó.
3. **Stampede detector**: so sell share và cụm lệnh bán lớn của giờ hiện tại với phân phối 24h (z-score), cộng tín hiệu top trader đang xả và holder giảm → mức `calm | elevated | stampede` với các tín hiệu giải thích.
4. **Exit Score 0–100, giải thích được**: tổng hợp tỉ lệ size/P10, lambda, dominance, holders trend, concentration, stampede thành một điểm với bảng đóng góp từng yếu tố; dải `open | narrow | closing | shut`. Tham số cố định, deterministic; ghi chú calibration từ Live Proof (số mẫu thật rơi vào từng dải và sai số).

Execution-quality report và webhook đều dựa trên các đại lượng này (chi phí ẩn thực tế so với lambda dự báo; webhook bắn khi band/stampede đổi hoặc P10 tụt > 25%), không bắn theo dữ liệu thô.

## Không làm

- Không đua mảng ví (sniper, bundle, dev wallet) với DeFade/GMGN.
- Không backtester, không LP planner, không trả tiền theo call (x402).
- Không tự giữ khóa, không tự gửi giao dịch; Blink chỉ trả transaction để ví ký.
- Không thay đổi mô hình P10/replay hiện có.

## Phản mục tiêu

- Số liệu gán nhãn sai (như "24h flow" nhưng chỉ phủ vài phút). Mọi cửa sổ phải in cửa sổ thật và độ phủ.
- Giao diện đẹp nhưng không chạy từ README. Mọi tính năng phải có fixture và test.
- Lộ key: key chỉ ở env trên server; `.env.example` không có giá trị thật.

## Ràng buộc

- Node ≥ 24 ESM, không framework, không bước build, vanilla JS trong `public/`, SQLite `node:sqlite`, test bằng `node --test`.
- CoinGecko Analyst: 500 req/phút, 500k call/tháng, hết hạn 31/12; cache theo mint, không gọi lặp.
- `liquidity_events` chỉ có PumpSwap và Meteora DAMM v2 trên Solana: dùng khi có, báo "không theo dõi" khi không.
- Deploy: Docker trên dev2, image tag = commit, compose tại `/opt/exit-window`.

## Các hướng đã cân nhắc

1. **API cho bot trước, UI trình diễn các số đó** (chọn): khớp người dùng đích và tiêu chí Solana; UI vẫn là mặt tiền chấm điểm.
2. Terminal trước: đẹp, nhưng đụng DeFade/GMGN và không khớp "bot".
3. Tự thành bot thoát lệnh: điểm Solana cao nhất nhưng rủi ro lớn; lấy một lát (Blink) ghép vào hướng 1.

## Quyết định về cách làm (của tôi, user có thể sửa)

- Hợp đồng API nằm ở `docs/api-contract-v2.md`; hai agent (backend, UI) làm song song trên hai nhánh từ `integrate/insights-ux`, UI dựng trên fixture đúng hợp đồng, backend trả đúng hợp đồng.
- Flow 24h: `trades/range` theo từng pool đang theo dõi, tối đa 8 trang × 300 lệnh mỗi pool, bucket theo giờ; nếu không phủ hết 24h thì `coverage.complete=false` và nhãn "last N trades · HH:MM–HH:MM UTC".
- Top traders là số liệu tích lũy toàn thời gian của GeckoTerminal: gắn nhãn "all-time"; chỉ báo "một ví chi phối" tính trên tổng sellUsd của top 10.
- Holders trend: `holders_chart?days=7`, hướng theo biến đổi % 7 ngày, ngưỡng cảnh báo −5%.
- Execution report: giá tham chiếu = close của nến phút của pool nơi lệnh khớp (`pools/{pool}/ohlcv/minute`, cache theo pool+phút); slippage ẩn = (ref − fill)/ref với lệnh bán. Tối đa 200 lệnh gần nhất hoặc 30 ngày.
- Blink: GET trả metadata với 3 nút (lát đề xuất, 50%, 100% của lát), POST nhận `account`, gọi Jupiter `swap/v2/order` với `taker=account`, trả `transaction`. Có `actions.json` và header CORS theo spec Solana Actions.
- Webhook: URL + secret theo watch, HMAC-SHA256 trên body, retry 3 lần, lưu lần gửi cuối; chỉ tài khoản đã đăng nhập.
- UI dùng ngôn ngữ thiết kế hiện có (nền tối, accent tím), nâng cấp hệ thống token, chart SVG inline, responsive 375–1440, ảnh chụp trước/sau trong `docs/ui-redesign/`.

## Để lại cho người xây

Chia slice của ladder, cách vẽ chart, câu chữ cảnh báo, cấu trúc file trong `public/`, cách cache.
