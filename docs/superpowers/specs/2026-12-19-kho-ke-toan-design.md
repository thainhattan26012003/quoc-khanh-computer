# Thiết kế: Kho đầy đủ, giá vốn, công nợ, hóa đơn điện tử (đợt 2, chốt 19/12/2026)

Nghiên cứu nguồn gốc: [docs/research-kho-ke-toan.md](../../research-kho-ke-toan.md). Bản này thay `docs/spec.md` §4 "Kho đầy đủ (đợt 2)" ở những điểm ghi dưới đây.

## Căn cứ (tóm từ nghiên cứu, mục A và E)

- Giá xuất kho theo bình quân gia quyền "sau từng lô hàng nhập về" là hợp lệ (TT 99/2025 PL II; TT 133/2016 Điều 22.8). Đã chọn thì dùng nhất quán.
- Giá vốn ghi theo giá chưa VAT, vì công ty khấu trừ VAT đầu vào (TT 99/2025 PL II khoản 6; TT 133 Điều 22.6).
- Phiếu nhập, phiếu xuất, biên bản kiểm kê là mẫu tham khảo. Được tự thiết kế nếu đủ 7 nội dung của Luật Kế toán Điều 16.1.
- Sổ ghi bằng máy chỉ được sửa bằng chứng từ điều chỉnh (Luật Kế toán Điều 27.4). Phần mềm phải lưu dấu vết khi sửa (TT 99 Điều 28). Chứng từ lưu ít nhất 10 năm (Điều 41.5).
- Thuế suất GTGT của máy tính, linh kiện, màn hình, gear, thiết bị mạng: 8% đến hết 31/12/2026 (NĐ 174/2025). Từ 01/01/2027 về 10% nếu không có văn bản gia hạn.
- Hóa đơn điện tử: từ 01/7/2026 theo NĐ 254/2026 và TT 91/2026 (thay NĐ 123/2020, NĐ 70/2025, TT 32/2025). Mỗi lần bán lập một hóa đơn; khách không cho thông tin thì ghi "Bán cho người tiêu dùng". Phần 3 bám hai văn bản này.

## Chủ đã chốt (19/12/2026)

| Câu hỏi | Trả lời |
|---|---|
| "Đồng bộ lên web" | Trang quản trị là nguồn chính. Web và admin dùng chung CSDL, sửa là web đổi (đợt 1 đã chạy kiểu này). Không đồng bộ với phần mềm ngoài. |
| Kế toán đang dùng | Excel tự làm, không MISA. |
| Phạm vi | Phiếu kho + giá vốn + lãi gộp; nhà cung cấp + công nợ; **hóa đơn điện tử** (đổi so với spec cũ "không làm"). **Serial + tra bảo hành để sau.** |
| Giá vốn đầu kỳ | File Excel hiện có cột giá nhập cho từng mã. |
| Nhà cung cấp hóa đơn điện tử | Chưa rõ, chủ hỏi lại kế toán. |
| Xuất hóa đơn | Hiện xuất cho mọi đơn bán. |
| VAT | Giá bán trên web đã gồm VAT. Hàng nhập có hóa đơn VAT (khấu trừ đầu vào). |
| File Excel kế toán cần | Nhập–xuất–tồn, thẻ kho từng mã, công nợ, bảng kê hóa đơn. |
| Sửa tồn | Chỉ qua phiếu. Ô Tồn kho trên sản phẩm và cột Tồn trong Excel sản phẩm chỉ để xem. Sửa nhiều mã thì tải phiếu kiểm kê bằng Excel. |
| Ghi lùi ngày | Có. Giá vốn các lần xuất sau ngày đó tự tính lại. Tháng đã khóa sổ thì không ghi vào được. |
| In phiếu | Có, in từ admin, A4, có chỗ ký. |

## Chia làm 3 phần, làm theo thứ tự

1. **Kho và giá vốn** (kế hoạch 1, viết ngay): nhà cung cấp, phiếu kho, giá vốn bình quân, giá vốn của đơn bán, tồn đầu kỳ, khóa sổ, in phiếu, báo cáo nhập–xuất–tồn, thẻ kho, lãi gộp, bảng kê hóa đơn mua vào.
2. **Công nợ** (kế hoạch 2): phải trả nhà cung cấp từ phiếu nhập, phải thu khách từ đơn, các lần trả, quá hạn, file công nợ. Cần hỏi thêm chủ trước khi viết (xem cuối bản này).
3. **Hóa đơn điện tử** (kế hoạch 3): bị chặn đến khi biết nhà cung cấp hóa đơn. Phần 1 chuẩn bị sẵn thuế suất trên sản phẩm và dòng đơn.

Mỗi phần chạy được và test được một mình. Phần 2 và 3 dùng dữ liệu phần 1 tạo ra.

## Không làm (đợt này)

Serial và tra bảo hành; nhiều kho; đồng bộ với MISA, KiotViet hay phần mềm khác; sổ sách thuế, tờ khai; chi phí vận hành; phiếu chuyển kho; phân quyền khác nhau giữa 3 tài khoản (spec §4 giữ "cùng quyền").

## Không được xảy ra

- Số tồn hay giá vốn lộ ra trình duyệt của khách (`stockQty`, `avgCost`, `stockValue`, `soldCount`).
- Tồn kho đổi mà không có dòng sổ kho tương ứng; tổng `qtyChange` của một sản phẩm khác `stockQty`.
- Phiếu đã ghi sổ bị sửa nội dung, hoặc dòng sổ kho bị xóa. Muốn sửa thì hủy phiếu (ghi dòng đảo) rồi chép thành phiếu mới. Chặn bằng hook, vì Local API của Payload bỏ qua access.
- Ghi, hủy phiếu hoặc tính lại giá vốn làm đổi số liệu của ngày đã khóa sổ.
- Hai thao tác đồng thời trên cùng sản phẩm làm lệch tồn hay giá trị tồn (giữ cách khóa dòng theo id tăng dần của đợt 1).

## Khái niệm

- **Phiếu kho**: chứng từ có nhiều dòng. Trạng thái Nháp → Đã ghi sổ → Đã hủy. Chỉ phiếu nháp sửa được.
- **Xuất bán**: không có phiếu riêng. Đơn hàng là chứng từ xuất (đợt 1 đã trừ kho khi đơn chốt). Từ đơn in được "Phiếu xuất kho".
- **Dòng sổ kho** (`stock-movements`, đã có): mỗi sản phẩm một dòng cho mỗi lần đổi tồn. Thêm: thời điểm phát sinh, đơn giá vốn, giá trị đổi, số dư sau dòng (số lượng, giá trị).
- **Giá vốn bình quân liên hoàn** (bình quân gia quyền sau mỗi lần nhập): giá vốn = giá trị tồn / số tồn, tính lại sau mỗi dòng theo thứ tự thời gian.
- **Khóa sổ**: ngày `lockedThrough` trong cài đặt. Không ghi, hủy phiếu có ngày ≤ ngày khóa; tính lại giá vốn không đụng dòng có thời điểm ≤ ngày khóa.

## Loại phiếu

| Mã | Loại | Đối tượng | Dòng phiếu | Số lượng | Giá trị |
|---|---|---|---|---|---|
| DK | Tồn đầu kỳ | — | sản phẩm, số lượng, đơn giá vốn | **đặt bằng** số trên phiếu | đặt bằng số lượng × đơn giá |
| NM | Nhập mua | nhà cung cấp, ký hiệu + số + ngày hóa đơn | sản phẩm, số lượng, đơn giá chưa VAT, thuế suất | + | + số lượng × đơn giá chưa VAT |
| TL | Trả nhà cung cấp | nhà cung cấp, phiếu NM gốc (tùy chọn) | sản phẩm, số lượng, đơn giá trả | − | − số lượng × đơn giá trả (mặc định: đơn giá của phiếu NM gốc) ¹ |
| KT | Khách trả hàng | đơn hàng gốc | sản phẩm (trong đơn), số lượng | + | + số lượng × giá vốn lúc bán của đơn đó ² |
| XH | Xuất hủy | lý do | sản phẩm, số lượng | − | − số lượng × giá vốn bình quân |
| KK | Kiểm kê | — | sản phẩm, số đếm được | **đặt bằng** số đếm | chênh lệch × giá vốn bình quân |

¹ ERPNext và Odoo xuất trả theo giá bình quân hiện tại. Ở đây chọn giá mua gốc để giá trị hàng trả khớp số tiền nhà cung cấp ghi giảm nợ (phần 2). Kế toán xác nhận (nghiên cứu, câu hỏi 5). Đổi cách tính chỉ sửa một nhánh trong `replayChain`.
² Giống Odoo ("valued at the unit cost at which they left"). ERPNext dùng giá bình quân lúc trả. Kế toán xác nhận (câu hỏi 5).

Mã phiếu: `<mã loại>-<yymm>-<4 số>`, ví dụ `NM-2612-0001`, đánh số riêng từng loại từng tháng theo ngày chứng từ.

Phiếu "đặt bằng" (DK, KK) lưu số đích, không lưu số chênh: khi một phiếu lùi ngày chen vào trước, số chênh tự tính lại, vì số đếm mới là sự thật.

## Quy tắc tính giá trị (hàm thuần, test kỹ)

Đi qua các dòng sổ của một sản phẩm theo `occurredAt`, bằng nhau thì theo id:

1. Dòng vào có đơn giá (DK, NM): giá trị cộng = số lượng × đơn giá.
2. Dòng ra theo bình quân (bán, XH, KK thiếu): giá trị trừ = làm tròn(số lượng × giá trị tồn / số tồn). Nếu xuất hết (số tồn sau = 0) thì giá trị sau = 0, phần lẻ do làm tròn dồn vào dòng này.
3. Hủy đơn đã chốt, bớt dòng đơn, khách trả: hoàn đúng giá vốn lúc bán của đơn đó (giá trị bán của đơn / số lượng bán của đơn cho sản phẩm này).
4. **Bán khi tồn ≤ 0** (hàng đặt trước): tạm tính theo giá vốn bình quân gần nhất (chưa có thì 0, đánh dấu `costMissing`). Khi dòng nhập đơn giá c gặp tồn âm, dòng đó mang thêm `cogsAdjust` sao cho giá trị sau = số tồn sau × c. `cogsAdjust` âm là giá vốn hàng bán tăng thêm, tính vào ngày nhập; không tạo dòng sổ riêng. Khớp với ERPNext và Odoo: khi tồn ≤ 0, giá bình quân mới bằng giá nhập.
5. Tiền là số nguyên đồng, làm tròn nửa lên. Giá vốn bình quân lưu thêm 2 số lẻ để hiển thị.

Thời điểm phát sinh: đơn hàng dùng giờ thật lúc chốt, hủy hoặc sửa. Phiếu có ngày chứng từ là hôm nay dùng giờ ghi sổ; phiếu lùi ngày dùng đầu ngày đó (giờ Việt Nam) cho phiếu vào (DK, NM, KT), cuối ngày đó cho phiếu ra và kiểm kê (TL, XH, KK). Không cho ngày chứng từ ở tương lai.

Ghi sổ, hủy phiếu hay đổi đơn: khóa dòng sản phẩm theo id tăng dần, ghi dòng sổ, rồi tính lại chuỗi của từng sản phẩm từ dòng sớm nhất bị ảnh hưởng, cập nhật `stockQty`, `stockValue`, `avgCost` trong cùng transaction.

**Hủy phiếu** (như ERPNext, khớp Luật Kế toán Điều 27.4): chỉ cho khi ngày chứng từ chưa khóa. Các dòng sổ của phiếu được đánh dấu `cancelled`. Mỗi dòng có thêm một dòng đảo: cùng `occurredAt`, số lượng và giá trị bằng số âm của dòng gốc, `reverses` trỏ về dòng gốc, cũng mang cờ `cancelled`. Sau đó tính lại chuỗi từ dòng gốc sớm nhất. Việc tính lại và mọi báo cáo bỏ qua dòng `cancelled`, nên kết quả như phiếu chưa từng có. Không xóa dòng nào. Phiếu giữ trạng thái Đã hủy kèm lý do; nhật ký ghi ai hủy. Đơn hàng giữ cách đợt 1: ghi thêm dòng chênh lệch, không xóa.

Hệ quả của việc tính lại: lãi gộp của các ngày chưa khóa có thể đổi khi có phiếu lùi ngày. File đã tải trước đó không còn khớp. Khóa sổ tháng để chốt số.

## Đổi trên dữ liệu đang có

- `products`: thêm `avgCost`, `stockValue` (chỉ nhân viên đọc, chỉ server ghi), `vatRate` (0, 5, 8, 10 hoặc để trống = theo bảng thuế suất mặc định). `stockQty` thành chỉ đọc; tạo sản phẩm mới luôn tồn 0. Bỏ ô "Lý do sửa tồn".
- `site-settings`: thêm bảng `vatRates` (từ ngày, thuế suất). Migration điền sẵn: từ 01/07/2025 là 8, từ 01/01/2027 là 10. Có văn bản gia hạn thì chủ sửa bảng, không cần sửa code.
- `orders.lines`: thêm `vatRate`, chụp lúc tạo dòng: thuế suất của sản phẩm, trống thì lấy theo bảng tại thời điểm đó. Không tính lại về sau.
- `stock-movements`: thêm `voucher`, `occurredAt`, `targetQty` (cho DK, KK), `unitCost`, `valueChange`, `cogsAdjust`, `qtyAfter`, `valueAfter`, `avgAfter`, `costMissing`, `cancelled`, `reverses`; trường `reason` (giữ tên) thêm giá trị `opening`, `purchase`, `purchase_return`, `customer_return`, `write_off`, `stocktake`. Dòng cũ: migration điền `occurredAt = createdAt`, chạy lại chuỗi số lượng, giá trị = 0; sản phẩm nào tổng `qtyChange` khác `stockQty` thì thêm một dòng `manual_adjust` "Đối chiếu khi chuyển đổi".
- Excel sản phẩm: cột Tồn chỉ để xem; nhập lại thì bỏ qua cột Tồn kèm cảnh báo. Thêm 2 file mới: tồn đầu kỳ (SKU, số lượng, giá nhập) và kiểm kê (tải mẫu có sẵn SKU, tên, tồn hệ thống; điền số đếm; tải lên thành phiếu KK nháp).
- `site-settings`: thêm `lockedThrough` (chỉ nhân viên đọc, không được ≥ hôm nay).
- Mới: `suppliers` (tên, MST, SĐT, địa chỉ, ghi chú), `inventory-vouchers`.

## Màn hình

- Admin Payload: "Phiếu kho" (danh sách lọc theo loại, trạng thái, ngày) và "Nhà cung cấp". Trong phiếu: nút **Ghi sổ**, **Hủy phiếu** (bắt nhập lý do), **In**, **Chép thành phiếu mới**. Phiếu đã ghi sổ hiện chỉ đọc.
- In: trang `/nhanh/in/phieu/[id]` và `/nhanh/in/don/[code]` (phiếu xuất kho của đơn), khổ A4, theo bố cục 01-VT, 02-VT, 05-VT, có đủ 7 nội dung của Điều 16: tên và số phiếu; ngày; tên, địa chỉ, MST công ty; tên, địa chỉ bên giao hoặc nhận; lý do nhập/xuất; dòng hàng có số lượng, đơn giá, thành tiền, tổng bằng số và bằng chữ; chỗ ký và họ tên người lập, người giao/nhận, thủ kho, kế toán trưởng. Biên bản kiểm kê có giờ kiểm, số theo sổ, số đếm, thừa, thiếu, và khung "Ý kiến xử lý chênh lệch".
- Báo cáo `/nhanh/bao-cao`, mỗi báo cáo xem trên màn hình và tải Excel: **Nhập–xuất–tồn** (khoảng ngày; mỗi mã: tồn đầu, nhập, xuất, tồn cuối, cả số lượng và giá trị), **Thẻ kho** (một mã, khoảng ngày; từng dòng: ngày, số chứng từ, diễn giải, nhập, xuất, tồn, đơn giá vốn), **Lãi gộp** (khoảng ngày, nhóm theo ngày, tháng, sản phẩm hoặc danh mục: doanh thu chưa VAT, giá vốn, lãi gộp, tỷ lệ; dòng riêng cho hàng hủy và chênh lệch kiểm kê), **Bảng kê hóa đơn mua vào** (từ phiếu NM, TL: nhà cung cấp, MST, ký hiệu, số, ngày hóa đơn, tiền chưa thuế, thuế suất, tiền thuế).
- Dashboard thêm 2 ô: giá trị tồn kho, lãi gộp tháng này. Báo cáo có dòng cảnh báo khi còn sản phẩm chưa có giá vốn đầu kỳ.
- Doanh thu chưa VAT của một dòng đơn = làm tròn(đơn giá × số lượng × 100 / (100 + thuế suất)). Doanh thu và giá vốn của đơn tính vào thời điểm chốt; hủy hoặc khách trả trừ lại vào thời điểm đó.

## Rủi ro chính

- **Tồn âm do hàng đặt trước** làm giá vốn tạm sai đến khi hàng về: quy tắc 4 xử lý, có test riêng.
- **Phiếu lùi ngày** tính lại nhiều dòng: số dòng mỗi sản phẩm nhỏ (vài trăm), tính lại một sản phẩm một lần trong transaction.
- **Chuyển đổi**: sau khi ra mắt, mọi sản phẩm cần phiếu DK; báo cáo nhắc tên các mã còn thiếu.

## Còn phải hỏi chủ và kế toán

Không chặn phần 1 (đã chọn mặc định, đổi được sau):
- Chế độ kế toán đang theo (TT 133, TT 58 cho DN siêu nhỏ, hay TT 99). Sổ thuế tính giá xuất kho bình quân cả tháng hay sau mỗi lần nhập? App tính sau mỗi lần nhập. Nếu sổ thuế dùng bình quân tháng thì thêm một báo cáo riêng, không đổi sổ kho.
- Giá khi khách trả hàng và khi trả nhà cung cấp (chú thích ¹ ²).
- Giá web từ 01/01/2027 khi VAT về 10%: giữ giá gồm thuế hay tăng giá.

Chặn phần 2 (công nợ):
- Khách nào được nợ (khách sỉ, tiệm net)? Hạn nợ mặc định cho khách và cho nhà cung cấp?
- Đơn hàng chưa có trạng thái "đã thu tiền". Ghi nhận tiền thu ở đâu?
- Lần trả tiền phải ghi tiền mặt hay chuyển khoản. Hóa đơn mua từ 5 triệu trả tiền mặt thì mất khấu trừ VAT (NĐ 181/2025 Điều 26, mới đọc qua đoạn trích), nên cần cảnh báo.

Chặn phần 3 (hóa đơn điện tử):
- Nhà cung cấp hóa đơn đang dùng, loại hóa đơn (có mã, không mã, máy tính tiền), ký bằng USB token hay HSM/CloudCA. Ký bằng USB token thì máy chủ không tự ký được.
- Lập hóa đơn lúc giao hàng (chuyển quyền sở hữu), không lúc chốt đơn. Đơn giao tỉnh thu tiền khi giao thì lập lúc nào?
- Thêm phần "Xuất hóa đơn công ty" (MST, tên, địa chỉ, email) vào form đặt hàng và tạo đơn nhanh?
