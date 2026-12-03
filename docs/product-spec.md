# Exit Window Markets — Đặc tả sản phẩm và business

## Sản phẩm

Exit Window Markets giúp người quản lý vị thế spot trên Solana trả lời ba câu hỏi trước khi muốn thoát sang USDC. Vị thế phụ thuộc vào pool nào? Quy mô lệnh ảnh hưởng thế nào đến giá bán hiện tại? Khi nào cần xem lại kế hoạch thoát?

Nhóm dùng đầu tiên là treasury nhỏ, desk quản lý tài sản và trader giữ token long-tail. Họ có quy mô vị thế, thời hạn thoát và ngưỡng chi phí riêng. Trải nghiệm chính bắt đầu bằng một trang token có thể chia sẻ, sau đó chuyển sang báo giá theo quy mô và lưu kế hoạch theo dõi. Web và MCP dùng cùng mô hình.

## Luồng chính

1. Người dùng mở một Market Page từ link mint hoặc chọn token đang muốn đánh giá.
2. Họ nhập giá trị vị thế và mức tham gia khối lượng. Trang hiển thị pool, độ tập trung, nguồn và thời điểm dữ liệu.
3. Họ lấy Exit Ladder để xem USDC ước tính ở nhiều quy mô lệnh cùng sức chứa P10 theo lịch sử. Exit Risk Replay giải thích thêm quy mô phù hợp với ngân sách lỗ nếu cần.
4. Họ lưu một Exit Watch với thời hạn và ngưỡng chênh lệch báo giá. Khi điều kiện chuyển trạng thái, họ xem lý do và mốc dữ liệu trong nhật ký.
5. Nếu dùng agent, họ cấp key chỉ đọc cho watch. Agent lấy trạng thái, sự kiện và lý do qua MCP để đưa vào báo cáo hoặc quy trình duyệt giao dịch.

## 1. Market Page

**Nhu cầu.** Trader cần cùng một địa chỉ tham chiếu để xem và thảo luận về token Solana. Việc nhận diện dùng SPL mint, vì nhiều token có thể trùng symbol.

| Hạng mục | Hành vi sản phẩm |
| --- | --- |
| Đường dẫn | Mở trực tiếp bằng `/markets/<mint>`. Tải lại trang và chuyển token bằng Back/Forward vẫn mở đúng mint. Link chia sẻ chứa mint và chỉ dẫn người nhận đến trang thị trường. |
| Nhận diện | Hiển thị token, giá tham chiếu USD và các pool token/USDC được tìm thấy. Người dùng có thể dán mint khác để phân tích. |
| Tập trung | Ưu tiên tối đa bốn pool trực tiếp trong danh sách phát hiện. Trang cho thấy mỗi pool đóng góp bao nhiêu khối lượng trong các giờ có dữ liệu chung và pool nào được loại trong kịch bản mất thanh khoản. |
| Độ mới | Hiển thị nguồn và thời điểm nến hoàn tất mới nhất, kèm trạng thái nếu nguồn trả snapshot đã lưu hoặc thiếu lịch sử pool. |
| Dữ liệu gián đoạn | Khi lịch sử không tải được, trang hiển thị lý do. Exit Ladder và watch vẫn mở theo mint để người dùng xem các kết quả còn có thể lấy được. |

**Điều kiện nghiệm thu.** Hai người mở cùng link nhận cùng mint. Số tiền và dữ liệu watch của người chia sẻ được giữ trong phiên của họ. Bảng pool dẫn đến đúng địa chỉ pool nguồn.

## 2. Exit Ladder

**Nhu cầu.** Một cặp có khối lượng lớn vẫn có thể trả giá khác nhau tùy quy mô bán. Trader cần thấy điều đó trong cùng màn hình với rủi ro thanh khoản lịch sử.

- Với vị thế $5.000, nút **Get Jupiter quotes** lấy báo giá cho $500, $5.000 và $50.000. Các mốc mặc định là 0,1×, 1× và 10×, nằm trong giới hạn $100 đến $10 triệu. Mốc trùng sau khi áp giới hạn chỉ được lấy một lần.
- Mỗi dòng hiển thị số USDC ước tính, tuyến giao dịch, thời điểm báo giá và chênh lệch giá theo đơn vị token so với lệnh tham chiếu nhỏ hơn. Chênh lệch dương nghĩa là lệnh lớn được báo giá ít USDC hơn trên mỗi token.
- Cùng màn hình hiển thị sức chứa P10 cho thời hạn đang chọn ở điều kiện cơ sở và khi pool lớn nhất ngừng hoạt động. P10 là phân vị 10 của ngân sách khối lượng trong các cửa sổ lịch sử đủ dữ liệu.
- Báo giá có thể đi qua tập thanh khoản rộng hơn các pool USDC trực tiếp được dùng trong mô hình. Mỗi số đi cùng nguồn và thời điểm riêng. Nếu lệnh tham chiếu thất bại hoặc cách thời điểm báo giá cần so sánh hơn 45 giây, cột chênh lệch để trống cho dòng tương ứng.

**Điều kiện nghiệm thu.** Người dùng thấy mốc đúng quy mô mình nhập được đánh dấu. Nếu một mốc lỗi, các báo giá còn lại vẫn hiện. Ở mức tối thiểu $100, app vẫn có thể báo giá nhưng phần chênh lệch chờ một lệnh tham chiếu nhỏ hơn.

## 3. Exit Watch

**Nhu cầu.** Treasury cần biết kế hoạch thoát đã đổi trạng thái ở điểm nào, để không phải mở lại từng token và kiểm tra thủ công.

**Thông tin lưu.** Một watch gồm mint, giá trị vị thế, thời hạn 1/6/24/72 giờ, tỷ lệ tham gia và ngưỡng chênh lệch báo giá. Ví dụ dùng **$5.000 JUP trong 24 giờ, tham gia 5%, chênh lệch tối đa 1%**. Có thể bỏ trống ngưỡng báo giá để chỉ theo dõi sức chứa.

| Quy tắc | Khi phát cảnh báo | Bằng chứng hiển thị |
| --- | --- | --- |
| Sức chứa | P10 khi loại pool lớn nhất thấp hơn giá trị vị thế đã lưu. | Giới hạn và quy mô đã lưu, pool bị loại, nguồn và mốc nến. |
| Báo giá | Giá USDC trên mỗi token của lệnh đã lưu giảm hơn ngưỡng so với lệnh tham chiếu nhỏ hơn trong cùng lần kiểm tra. | Mốc lệnh nhỏ, chênh lệch, ngưỡng, USDC ước tính, thời điểm hai báo giá. |

Watch được kiểm tra nền khoảng mỗi năm phút khi dịch vụ đang chạy. Cảnh báo xuất hiện trong ứng dụng và qua MCP. Điều kiện vượt ngưỡng tạo một sự kiện khi lần đầu được xác nhận. Watch ghi sự kiện phục hồi khi điều kiện trở về trong giới hạn. Các lần kiểm tra liên tiếp cùng trạng thái dùng chung một sự kiện. Khoảng thiếu dữ liệu giữ trạng thái gần nhất đã xác nhận để tránh báo lặp. Khi thiếu dữ liệu hiện tại, màn hình thể hiện rõ phần đánh giá còn thiếu.

**API key cho agent.** Khi tạo watch, người dùng nhận một key chỉ đọc một lần. Key được gửi trong header Bearer tới MCP và chỉ đọc được watch đã cấp. Tool `read_exit_watch` trả cấu hình, mốc kiểm tra gần nhất, kết quả từng quy tắc và các sự kiện. Người dùng có thể cấp lại key hoặc dừng watch từ trình duyệt. Dừng watch giữ lịch sử và thu hồi key.

**Điều kiện nghiệm thu.** Watch được lưu và bộ kiểm tra vẫn chạy khi người dùng đóng trang. Mở lại cùng trình duyệt thấy lịch sử. Trình duyệt khác không thấy watch. Agent nhận cùng lý do như giao diện, và key cũ bị từ chối sau khi cấp lại hoặc dừng.

## Thiết kế trạng thái

| Trạng thái | Cách đọc |
| --- | --- |
| Pending check | Kế hoạch đã lưu, lần kiểm tra đầu tiên đang chờ. |
| Within limits | Tất cả điều kiện đang được theo dõi có đủ dữ liệu và nằm trong giới hạn. |
| Alert | Có ít nhất một điều kiện đã xác nhận vượt ngưỡng, kể cả khi điều kiện còn lại đang thiếu dữ liệu. |
| Data unavailable | Chưa xác nhận vượt ngưỡng ở điều kiện nào, và ít nhất một điều kiện thiếu dữ liệu để kết luận. |
| Stopped | Kế hoạch đã dừng. Chủ watch còn xem được lịch sử trong trình duyệt. |

## Tài khoản và dữ liệu

MVP dùng phiên trình duyệt để sở hữu watch, với cookie HttpOnly và SameSite. SQLite lưu cấu hình, kết quả gần nhất, lịch kiểm tra, lịch sử chuyển trạng thái và hash của key. Các quote được giữ ngắn hạn để gom yêu cầu trùng. Vị thế và watch thuộc dữ liệu riêng. Link Market Page công khai theo phạm vi truy cập của host, còn agent key chỉ mở dữ liệu của đúng watch đã cấp.

Bản hosted cần một Node.js service chạy liên tục và ổ lưu bền vững cho `WATCH_DB_PATH`. Giới hạn vận hành hiện tại là năm watch đang chạy trên mỗi phiên trình duyệt và 50 watch trên một instance. Ứng dụng hiển thị 10 sự kiện gần nhất của mỗi watch.

Khi triển khai đa thiết bị hoặc theo team, bước tiếp theo là Sign In With Solana và workspace dùng PostgreSQL. Workspace trở thành chủ sở hữu watch, key và hạn mức. Đăng nhập bằng ví xác minh danh tính bằng chữ ký thông điệp. [Tài liệu xác thực Solana](https://solana.com/developers/docs/frontend/messages-and-auth)

## Mô hình kinh doanh

| Gói đề xuất | Ai dùng và trả tiền cho giá trị gì |
| --- | --- |
| Free | Trader thử Market Page, Exit Ladder và một số watch để đánh giá độ hữu ích trên thị trường mình quan tâm. |
| Pro | Trader thường xuyên theo dõi nhiều vị thế, cần nhiều watch và tích hợp agent qua key. Giả thuyết giá thử là **$49/tháng**. |
| Team | Treasury cần workspace chung, phân quyền, chính sách theo dõi chuẩn và nhật ký phục vụ duyệt giao dịch. Giả thuyết giá thử là **$199/tháng**. |
| B2B | Ví, launchpad hoặc công cụ treasury nhúng đánh giá theo quy mô vị thế vào điểm trader chuẩn bị giao dịch. Có thể tính theo workspace hoặc mức sử dụng. |

Các mức giá là giả thuyết pilot. Mô hình doanh thu ưu tiên thuê bao cho việc theo dõi vị thế, cảnh báo theo ngưỡng và bằng chứng có thể truy lại. Trước khi bán quyền truy cập thương mại qua API/MCP, xác nhận phạm vi cấp phép dữ liệu, yêu cầu attribution và phạm vi xuất dữ liệu. [Điều khoản CoinGecko API](https://www.coingecko.com/en/api_terms) · [Hướng dẫn cấp phép](https://support.coingecko.com/articles/1043089972-what-are-the-differences-between-commercial-and-custom-licenses)

## Chỉ số kiểm chứng

- **Kích hoạt:** tỷ lệ phiên Market Page có báo giá, và tỷ lệ lần xem báo giá dẫn đến một watch.
- **Quay lại:** số workspace mở lại một cảnh báo hoặc lấy lại báo giá trong tuần sau khi lưu watch.
- **Chất lượng:** tỷ lệ kiểm tra có đủ dữ liệu theo từng nguồn, độ trễ từ lúc phát hiện đến lúc hiển thị và số cảnh báo lặp.
- **Chi phí:** số lượt gọi Jupiter và CoinGecko trên mỗi watch đang hoạt động, tỷ lệ gom được truy vấn trùng và chi phí trên mỗi workspace.
- **Giá trị:** số trường hợp người dùng ghi nhận đã điều chỉnh quy mô hoặc thời hạn sau khi xem phân tích, và mức sẵn sàng trả phí qua pilot.

## Demo dự thi

Mở trang JUP bằng link mint, nhập $5.000, rồi lấy ba mốc Jupiter. So sánh báo giá hiện tại với sức chứa P10 khi bỏ pool lớn nhất. Mở Exit Risk Replay để xem tác động của ngân sách lỗ lên quy mô. Lưu một watch có thời hạn đủ ngắn để thấy cách cảnh báo được giải thích. Dùng key chỉ đọc để gọi `read_exit_watch` và đối chiếu nguồn cùng mốc thời gian trên web.

Dữ liệu nến theo giờ đến từ CoinGecko hoặc GeckoTerminal. Báo giá hiện tại đến từ Jupiter. Mô hình dùng thanh khoản được quan sát, tỷ lệ tham gia và các giả định do người dùng đặt. [CoinGecko Pool OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) · [Jupiter Swap V2](https://developers.jup.ag/docs/swap/order-and-execute) · [Thể lệ Long Tail](https://superteam.fun/earn/listing/long-tail-trading-and-financial-markets-with-coingecko-data/)
